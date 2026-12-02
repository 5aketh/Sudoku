from datetime import datetime, timezone
import json
from pathlib import Path
import cv2
import numpy as np
import torch
from model import SudokuDigitCNN, _center_blob_to_28x28


class SudokuEngine:
    """Grid localization, perspective warping, batched CNN digit inference, HITL logging, and logic solver."""

    WARP_SIZE = 450
    CELL_SIZE = WARP_SIZE // 9

    def __init__(self, model_path: str = "sudoku_digit_cnn.pt", corrections_log_path: str = "corrections_log.json", min_confidence: float = 0.35):
        self.model_path = Path(model_path)
        self.corrections_log_path = Path(corrections_log_path)
        self.min_confidence = min_confidence
        self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu")

        if not self.model_path.exists():
            raise FileNotFoundError(f"Model checkpoint not found at {self.model_path}")

        model = SudokuDigitCNN(num_classes=10)
        state = torch.load(self.model_path, map_location=self.device)
        model.load_state_dict(state)
        model.to(self.device)
        model.eval()
        self.cnn_model = model

    # -------------------------------------------------------------------------
    # 1. Grid Detection & Perspective Warping
    # -------------------------------------------------------------------------
    @staticmethod
    def preprocess_for_contours(image: np.ndarray) -> np.ndarray:
        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY) if image.ndim == 3 else image
        blurred = cv2.GaussianBlur(gray, (5, 5), 0)
        return cv2.adaptiveThreshold(
            blurred, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY_INV, 11, 2
        )

    @classmethod
    def find_grid_contour(cls, image: np.ndarray, min_area_ratio: float = 0.12, pad_px: int = 24):
        """Finds the outer 4-point grid contour after adding a light border so edge-touching grids still close."""
        border_val = [255, 255, 255] if image.ndim == 3 else 255
        padded = cv2.copyMakeBorder(image, pad_px, pad_px, pad_px, pad_px, cv2.BORDER_CONSTANT, value=border_val)

        h, w = padded.shape[:2]
        min_area = h * w * min_area_ratio
        thresh = cls.preprocess_for_contours(padded)

        contours, _ = cv2.findContours(thresh, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        if not contours:
            return None

        for cnt in sorted(contours, key=cv2.contourArea, reverse=True)[:15]:
            area = cv2.contourArea(cnt)
            if area < min_area:
                break
            peri = cv2.arcLength(cnt, True)
            approx = cv2.approxPolyDP(cnt, 0.02 * peri, True)
            if len(approx) == 4 and cv2.isContourConvex(approx):
                pts = approx.reshape(4, 2).astype(np.float32) - float(pad_px)
                pts[:, 0] = np.clip(pts[:, 0], 0, image.shape[1] - 1)
                pts[:, 1] = np.clip(pts[:, 1], 0, image.shape[0] - 1)
                return pts

        return None

    @staticmethod
    def order_quad_points(pts: np.ndarray) -> np.ndarray:
        rect = np.zeros((4, 2), dtype=np.float32)
        s = pts.sum(axis=1)
        rect[0] = pts[np.argmin(s)]
        rect[2] = pts[np.argmax(s)]

        diff = np.diff(pts, axis=1).reshape(-1)
        rect[1] = pts[np.argmin(diff)]
        rect[3] = pts[np.argmax(diff)]
        return rect

    @staticmethod
    def apply_affine_transform(image: np.ndarray, angle_deg: float = 0.0, scale: float = 1.0) -> np.ndarray:
        if abs(angle_deg) < 1e-3 and abs(scale - 1.0) < 1e-3:
            return image
        h, w = image.shape[:2]
        mat = cv2.getRotationMatrix2D((w * 0.5, h * 0.5), angle_deg, scale)
        return cv2.warpAffine(image, mat, (w, h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)

    @classmethod
    def warp_grid(cls, image: np.ndarray, quad_pts: np.ndarray | None = None) -> np.ndarray:
        h, w = image.shape[:2]
        if quad_pts is None:
            quad_pts = cls.find_grid_contour(image)

        if quad_pts is not None and len(quad_pts) == 4:
            src = cls.order_quad_points(quad_pts)
        else:
            side = int(min(h, w) * 0.92)
            x0, y0 = (w - side) // 2, (h - side) // 2
            src = np.array(
                [[x0, y0], [x0 + side, y0], [x0 + side, y0 + side], [x0, y0 + side]],
                dtype=np.float32,
            )

        dst = np.array(
            [
                [0, 0],
                [cls.WARP_SIZE - 1, 0],
                [cls.WARP_SIZE - 1, cls.WARP_SIZE - 1],
                [0, cls.WARP_SIZE - 1],
            ],
            dtype=np.float32,
        )
        transform = cv2.getPerspectiveTransform(src, dst)
        return cv2.warpPerspective(image, transform, (cls.WARP_SIZE, cls.WARP_SIZE))

    # -------------------------------------------------------------------------
    # 2. Cell Extraction & Batched CNN Recognition
    # -------------------------------------------------------------------------
    @classmethod
    def extract_cell_crop(cls, warped_grid: np.ndarray, row: int, col: int, inset_ratio: float = 0.20) -> np.ndarray:
        y0, y1 = row * cls.CELL_SIZE, (row + 1) * cls.CELL_SIZE
        x0, x1 = col * cls.CELL_SIZE, (col + 1) * cls.CELL_SIZE
        cell = warped_grid[y0:y1, x0:x1]
        py, px = int(cell.shape[0] * inset_ratio), int(cell.shape[1] * inset_ratio)
        return cell[py:cell.shape[0] - py, px:cell.shape[1] - px]

    @staticmethod
    def _prepare_cell_tensor_input(cell_bgr: np.ndarray, min_ink_ratio: float = 0.005) -> np.ndarray | None:
        gray = cv2.cvtColor(cell_bgr, cv2.COLOR_BGR2GRAY) if cell_bgr.ndim == 3 else cell_bgr
        h, w = gray.shape
        if h < 8 or w < 8:
            return None

        bg_val = float(np.percentile(gray, 75))
        thresh_val = bg_val - 30.0
        dark_pixels = int(np.count_nonzero(gray < thresh_val))

        if dark_pixels == 0 or (float(dark_pixels) / float(h * w)) < min_ink_ratio:
            return None

        _, bin_inv = cv2.threshold(gray, int(max(0, min(254, thresh_val))), 255, cv2.THRESH_BINARY_INV)
        centered = _center_blob_to_28x28(bin_inv, img_size=28, box_size=20)
        return (centered.astype(np.float32) / 255.0 - 0.5) / 0.5

    def _predict_batch_cnn(self, cell_tensors: list[np.ndarray]) -> list[int]:
        if not cell_tensors:
            return []

        batch = torch.from_numpy(np.stack(cell_tensors, axis=0)).unsqueeze(1).to(self.device)
        with torch.no_grad():
            probs = torch.softmax(self.cnn_model(batch), dim=1)
            conf, pred_cls = probs.max(dim=1)
            preds = []
            for p_val, cls_idx in zip(conf.tolist(), pred_cls.tolist()):
                if cls_idx == 0 or p_val < self.min_confidence:
                    preds.append(0)
                else:
                    preds.append(int(cls_idx))
            return preds

    def process_image(self, image_path: str | None = None, frame: np.ndarray | None = None, angle_deg: float = 0.0, scale: float = 1.0, save_debug_warp: bool = False) -> tuple[np.ndarray, np.ndarray]:
        if frame is not None:
            img = frame.copy()
        elif image_path is not None:
            img = cv2.imread(str(image_path))
            if img is None:
                raise ValueError(f"Unable to read image at path: {image_path}")
        else:
            raise ValueError("Provide either image_path or frame.")

        transformed = self.apply_affine_transform(img, angle_deg=angle_deg, scale=scale)
        quad = self.find_grid_contour(transformed)
        warped = self.warp_grid(transformed, quad)
        if save_debug_warp:
            cv2.imwrite("debug_warped.png", warped)

        grid = np.zeros((9, 9), dtype=int)
        pending_coords: list[tuple[int, int]] = []
        pending_arrays: list[np.ndarray] = []

        for r in range(9):
            for c in range(9):
                crop = self.extract_cell_crop(warped, r, c)
                norm_arr = self._prepare_cell_tensor_input(crop)
                if norm_arr is not None:
                    pending_coords.append((r, c))
                    pending_arrays.append(norm_arr)

        if pending_arrays:
            predictions = self._predict_batch_cnn(pending_arrays)
            for (r, c), digit in zip(pending_coords, predictions):
                grid[r, c] = digit

        return grid, warped

    # -------------------------------------------------------------------------
    # 3. Human-in-the-Loop Correction Logging
    # -------------------------------------------------------------------------
    def log_correction(self, grid: np.ndarray, source_label: str = "unknown") -> None:
        entry = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "source": source_label,
            "grid": [[int(v) for v in row] for row in grid],
        }
        records = []
        if self.corrections_log_path.exists():
            raw = json.loads(self.corrections_log_path.read_text(encoding="utf-8"))
            if isinstance(raw, list):
                records = raw

        records.append(entry)
        self.corrections_log_path.write_text(json.dumps(records, indent=2), encoding="utf-8")

    def reload_model(self) -> None:
        state = torch.load(self.model_path, map_location=self.device)
        self.cnn_model.load_state_dict(state)
        self.cnn_model.to(self.device)
        self.cnn_model.eval()

    def _count_log_entries(self) -> int:
        if not self.corrections_log_path.exists():
            return 0
        try:
            raw = json.loads(self.corrections_log_path.read_text(encoding="utf-8"))
            return len(raw) if isinstance(raw, list) else 0
        except Exception:
            return 0

    def auto_learn_if_needed(self, state_path: str = "learned_state.json", min_new_entries: int = 1, epochs: int = 3) -> bool:
        """Runs incremental fine-tuning when new entries have been added to corrections_log.json."""
        from model import fine_tune_from_logs

        total_entries = self._count_log_entries()
        if total_entries == 0:
            return False

        s_file = Path(state_path)
        trained_count = 0
        if s_file.exists():
            try:
                data = json.loads(s_file.read_text(encoding="utf-8"))
                trained_count = int(data.get("trained_entries", 0))
            except Exception:
                trained_count = 0

        if (total_entries - trained_count) < min_new_entries:
            return False

        updated = fine_tune_from_logs(
            model_path=str(self.model_path),
            corrections_log_path=str(self.corrections_log_path),
            epochs=epochs,
        )
        if updated:
            self.reload_model()
            s_file.write_text(
                json.dumps({"trained_entries": total_entries}, indent=2),
                encoding="utf-8",
            )
        return updated

    # -------------------------------------------------------------------------
    # 4. Constraint & Human-Logic Solver Engine
    # -------------------------------------------------------------------------
    @staticmethod
    def get_possible_values(grid: np.ndarray, row: int, col: int) -> set[int]:
        if grid[row, col] != 0:
            return set()
        br, bc = (row // 3) * 3, (col // 3) * 3
        used = (
            set(int(x) for x in grid[row, :] if x != 0)
            | set(int(x) for x in grid[:, col] if x != 0)
            | set(int(x) for x in grid[br:br + 3, bc:bc + 3].ravel() if x != 0)
        )
        return set(range(1, 10)) - used

    @staticmethod
    def get_all_candidates(grid: np.ndarray) -> dict[tuple[int, int], set[int]]:
        empty_rc = np.argwhere(grid == 0)
        return {
            (int(r), int(c)): SudokuEngine.get_possible_values(grid, int(r), int(c))
            for r, c in empty_rc
        }

    @staticmethod
    def get_connected_box_blockers(grid: np.ndarray, target_br: int, target_bc: int, val: int):
        """Finds rows and columns of `val` in horizontally and vertically connected 3x3 boxes."""
        match_rows: set[int] = set()
        match_cols: set[int] = set()
        row_blockers: list[tuple[int, int, int]] = []
        col_blockers: list[tuple[int, int, int]] = []

        for c_box in range(3):
            if c_box != target_bc:
                box_num = target_br * 3 + c_box + 1
                sub_box = grid[target_br * 3:target_br * 3 + 3, c_box * 3:c_box * 3 + 3]
                for lr, lc in np.argwhere(sub_box == val):
                    abs_r = target_br * 3 + int(lr)
                    abs_c = c_box * 3 + int(lc)
                    match_rows.add(abs_r)
                    row_blockers.append((abs_r, abs_c, box_num))

        for r_box in range(3):
            if r_box != target_br:
                box_num = r_box * 3 + target_bc + 1
                sub_box = grid[r_box * 3:r_box * 3 + 3, target_bc * 3:target_bc * 3 + 3]
                for lr, lc in np.argwhere(sub_box == val):
                    abs_r = r_box * 3 + int(lr)
                    abs_c = target_bc * 3 + int(lc)
                    match_cols.add(abs_c)
                    col_blockers.append((abs_r, abs_c, box_num))

        return sorted(match_rows), sorted(match_cols), row_blockers, col_blockers

    @staticmethod
    def _apply_naked_pairs_to_candidates(candidates: dict[tuple[int, int], set[int]]):
        houses = []
        for i in range(9):
            houses.append(("Row", i + 1, [(i, c) for c in range(9)]))
            houses.append(("Column", i + 1, [(r, i) for r in range(9)]))
        for br in range(3):
            for bc in range(3):
                box_num = br * 3 + bc + 1
                houses.append((
                    "Box",
                    box_num,
                    [(r, c) for r in range(br * 3, br * 3 + 3) for c in range(bc * 3, bc * 3 + 3)],
                ))

        for house_type, house_num, house_cells in houses:
            empty_in_house = [pos for pos in house_cells if pos in candidates]
            pair_groups: dict[tuple[int, int], list[tuple[int, int]]] = {}
            for pos in empty_in_house:
                cands = candidates[pos]
                if len(cands) == 2:
                    s_cands = sorted(cands)
                    pair_key = (s_cands[0], s_cands[1])
                    pair_groups.setdefault(pair_key, []).append(pos)

            for pair_vals, pair_cells in pair_groups.items():
                if len(pair_cells) == 2:
                    pair_set = set(pair_vals)
                    pruned_items = []
                    for pos in empty_in_house:
                        if pos not in pair_cells:
                            removed = sorted(candidates[pos] & pair_set)
                            if removed:
                                candidates[pos] -= pair_set
                                pruned_items.append(f"R{pos[0]+1}C{pos[1]+1} (removed {','.join(map(str, removed))})")

                    if pruned_items:
                        c1 = f"({pair_cells[0][0]+1},{pair_cells[0][1]+1})"
                        c2 = f"({pair_cells[1][0]+1},{pair_cells[1][1]+1})"
                        reason = (
                            f"Naked Pair {{{pair_vals[0]}, {pair_vals[1]}}} in {house_type} {house_num} "
                            f"at {c1} & {c2} restricted those digits to that pair, pruning {', '.join(pruned_items)}."
                        )
                        return True, reason

        return False, ""

    @classmethod
    def generate_human_steps(cls, initial_grid: np.ndarray, max_iterations: int = 120) -> list[dict]:
        steps: list[dict] = []
        working_grid = np.array(initial_grid, dtype=int).copy()
        pending_pair_note: str | None = None

        for _ in range(max_iterations):
            if not np.any(working_grid == 0):
                break

            # Step 0: Build pencil-mark candidate map across all empty cells
            candidates = cls.get_all_candidates(working_grid)
            if not candidates:
                break

            placed = False

            # --- 1. Hidden Single via Cross-Hatching ---
            for val in range(1, 10):
                if placed:
                    break
                for br in range(3):
                    for bc in range(3):
                        box_num = br * 3 + bc + 1
                        r0, c0 = br * 3, bc * 3
                        if val in working_grid[r0:r0 + 3, c0:c0 + 3]:
                            continue

                        open_cells = []
                        eliminated_notes = []
                        for r in range(r0, r0 + 3):
                            row_blocked = val in working_grid[r, :]
                            for c in range(c0, c0 + 3):
                                if working_grid[r, c] != 0:
                                    continue
                                col_blocked = val in working_grid[:, c]
                                if not row_blocked and not col_blocked and val in candidates.get((r, c), set()):
                                    open_cells.append((r, c))
                                else:
                                    blockers = []
                                    if row_blocked:
                                        blockers.append(f"Row {r+1} already contains {val}")
                                    if col_blocked:
                                        blockers.append(f"Col {c+1} already contains {val}")
                                    if blockers:
                                        eliminated_notes.append(f"({r+1},{c+1}) ruled out: {', '.join(blockers)}")

                        if len(open_cells) == 1:
                            r, c = open_cells[0]
                            working_grid[r, c] = val
                            match_rows, match_cols, row_blockers, col_blockers = cls.get_connected_box_blockers(
                                working_grid, br, bc, val
                            )

                            detail_bullets = []
                            for br_r, br_c, b_num in row_blockers:
                                detail_bullets.append(
                                    f"• Horizontal cross-hatch: {val} at ({br_r+1}, {br_c+1}) in Box {b_num} blocks Row {br_r+1}."
                                )
                            for bc_r, bc_c, b_num in col_blockers:
                                detail_bullets.append(
                                    f"• Vertical cross-hatch: {val} at ({bc_r+1}, {bc_c+1}) in Box {b_num} blocks Col {bc_c+1}."
                                )
                            if not detail_bullets and eliminated_notes:
                                detail_bullets.append(f"• {eliminated_notes[0]}.")

                            lead = f"[Follow-up to {pending_pair_note}]\n" if pending_pair_note else ""
                            pending_pair_note = None

                            explanation = (
                                f"{lead}Set R{r+1}C{c+1} = {val} (Box {box_num}, Hidden Single).\n"
                                f"• Box {box_num} lacks {val}, and R{r+1}C{c+1} is its only unobstructed empty square.\n"
                                + "\n".join(detail_bullets)
                            )

                            steps.append({
                                "row": r,
                                "col": c,
                                "val": val,
                                "technique": f"Hidden Single (Cross-Hatching for {val})",
                                "highlight_rows": match_rows,
                                "highlight_cols": match_cols,
                                "box": (br, bc),
                                "explanation": explanation,
                            })
                            placed = True
                            break
                    if placed:
                        break

            if placed:
                continue

            # --- 2. Naked Single Sorted by Fewest Pencil-Mark Possibilities (MRV) ---
            sorted_cells = sorted(candidates.items(), key=lambda item: (len(item[1]), item[0][0], item[0][1]))
            for (r, c), possible in sorted_cells:
                if len(possible) == 1:
                    val = next(iter(possible))
                    box_num = (r // 3) * 3 + (c // 3) + 1
                    br0, bc0 = (r // 3) * 3, (c // 3) * 3

                    row_vals = sorted(int(x) for x in working_grid[r, :] if x != 0)
                    col_vals = sorted(int(x) for x in working_grid[:, c] if x != 0)
                    box_vals = sorted(
                        int(x) for x in working_grid[br0:br0 + 3, bc0:bc0 + 3].ravel() if x != 0
                    )
                    ruled_out = sorted(set(row_vals) | set(col_vals) | set(box_vals))

                    working_grid[r, c] = val

                    lead = f"[Follow-up to {pending_pair_note}]\n" if pending_pair_note else ""
                    pending_pair_note = None

                    explanation = (
                        f"{lead}Set R{r+1}C{c+1} = {val} (Box {box_num}, Naked Single — fewest options: 1).\n"
                        f"• No Hidden Single was open; pencil marks left only {val} after ruling out {ruled_out} "
                        f"(Row {r+1}: {row_vals}, Col {c+1}: {col_vals}, Box {box_num}: {box_vals})."
                    )

                    steps.append({
                        "row": r,
                        "col": c,
                        "val": val,
                        "technique": "Naked Single (Fewest Pencil Marks)",
                        "highlight_rows": [r],
                        "highlight_cols": [c],
                        "box": (r // 3, c // 3),
                        "explanation": explanation,
                    })
                    placed = True
                    break

            if placed:
                continue

            # --- 3. Naked Pair Candidate Pruning ---
            pruned, pair_reason = cls._apply_naked_pairs_to_candidates(candidates)
            if pruned:
                pending_pair_note = pair_reason
                continue

            break

        return steps