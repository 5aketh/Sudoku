import json
from pathlib import Path
import cv2
import numpy as np
import torch
import torch.nn as nn
from torch.utils.data import ConcatDataset, DataLoader, Dataset
from torchvision import datasets, transforms


class SudokuDigitCNN(nn.Module):
    """Lightweight CNN for 28x28 single-channel Sudoku cells (0=blank/line/noise, 1..9=digits)."""

    def __init__(self, num_classes: int = 10):
        super().__init__()
        self.features = nn.Sequential(
            nn.Conv2d(1, 32, kernel_size=3, padding=1),
            nn.BatchNorm2d(32),
            nn.ReLU(inplace=True),
            nn.MaxPool2d(2),  # 28x28 -> 14x14

            nn.Conv2d(32, 64, kernel_size=3, padding=1),
            nn.BatchNorm2d(64),
            nn.ReLU(inplace=True),
            nn.MaxPool2d(2),  # 14x14 -> 7x7

            nn.Conv2d(64, 128, kernel_size=3, padding=1),
            nn.BatchNorm2d(128),
            nn.ReLU(inplace=True),
        )
        self.classifier = nn.Sequential(
            nn.Flatten(),
            nn.Dropout(0.3),
            nn.Linear(128 * 7 * 7, 128),
            nn.ReLU(inplace=True),
            nn.Dropout(0.2),
            nn.Linear(128, num_classes),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.classifier(self.features(x))


def _center_blob_to_28x28(bin_inv: np.ndarray, img_size: int = 28, box_size: int = 20) -> np.ndarray:
    """Centers the largest valid non-line foreground blob onto a box_size x box_size box inside img_size x img_size."""
    h, w = bin_inv.shape
    num_labels, _, stats, _ = cv2.connectedComponentsWithStats(bin_inv, connectivity=8)

    best_box = None
    best_area = 0
    for i in range(1, num_labels):
        bx = int(stats[i, cv2.CC_STAT_LEFT])
        by = int(stats[i, cv2.CC_STAT_TOP])
        bw = int(stats[i, cv2.CC_STAT_WIDTH])
        bh = int(stats[i, cv2.CC_STAT_HEIGHT])
        area = int(stats[i, cv2.CC_STAT_AREA])

        # Skip grid lines spanning nearly the full width or height
        if bw >= int(w * 0.85) or bh >= int(h * 0.85):
            continue
        if area > best_area:
            best_area = area
            best_box = (bx, by, bw, bh)

    canvas = np.zeros((img_size, img_size), dtype=np.uint8)
    if best_box is None or best_area < 8:
        return cv2.resize(bin_inv, (img_size, img_size), interpolation=cv2.INTER_AREA)

    bx, by, bw, bh = best_box
    crop = bin_inv[by:by + bh, bx:bx + bw]
    scale = min(box_size / max(1, bw), box_size / max(1, bh))
    nw = max(1, int(round(bw * scale)))
    nh = max(1, int(round(bh * scale)))
    resized_blob = cv2.resize(crop, (nw, nh), interpolation=cv2.INTER_AREA)

    ox = (img_size - nw) // 2
    oy = (img_size - nh) // 2
    canvas[oy:oy + nh, ox:ox + nw] = resized_blob
    return canvas


class SyntheticSudokuCellsDataset(Dataset):
    """Generates multi-font digits (1..9) and explicit blank/line/noise non-digits (0)."""

    def __init__(self, samples_per_digit: int = 1300, blank_samples: int = 9000, img_size: int = 28, seed: int = 42):
        self.samples_per_digit = samples_per_digit
        self.blank_samples = blank_samples
        self.img_size = img_size
        self.rng = np.random.default_rng(seed)
        self.cv_fonts = [
            cv2.FONT_HERSHEY_SIMPLEX,
            cv2.FONT_HERSHEY_PLAIN,
            cv2.FONT_HERSHEY_DUPLEX,
            cv2.FONT_HERSHEY_COMPLEX,
            cv2.FONT_HERSHEY_TRIPLEX,
            cv2.FONT_HERSHEY_SCRIPT_SIMPLEX,
            cv2.FONT_HERSHEY_COMPLEX_SMALL,
        ]
        self.total_digits = 9 * self.samples_per_digit

    def __len__(self) -> int:
        return self.total_digits + self.blank_samples

    def _make_blank_or_line(self) -> np.ndarray:
        mode = int(self.rng.integers(0, 4))
        img = np.zeros((64, 64), dtype=np.uint8)

        if mode == 0:
            if self.rng.random() < 0.6:
                noise = self.rng.normal(0.0, float(self.rng.uniform(2.0, 14.0)), size=(64, 64))
                img = np.clip(noise, 0, 255).astype(np.uint8)
        elif mode == 1:
            for _ in range(int(self.rng.integers(1, 6))):
                x = int(self.rng.integers(2, 62))
                y = int(self.rng.integers(2, 62))
                cv2.circle(img, (x, y), int(self.rng.integers(1, 3)), int(self.rng.integers(120, 255)), -1)
        elif mode == 2:
            thick = int(self.rng.integers(2, 6))
            val = int(self.rng.integers(160, 255))
            if self.rng.random() < 0.5:
                y = int(self.rng.integers(2, 62))
                cv2.line(img, (0, y), (63, y), val, thick)
            else:
                x = int(self.rng.integers(2, 62))
                cv2.line(img, (x, 0), (x, 63), val, thick)
        else:
            thick = int(self.rng.integers(2, 5))
            val = int(self.rng.integers(160, 255))
            cx = int(self.rng.integers(4, 60))
            cy = int(self.rng.integers(4, 60))
            cv2.line(img, (0, cy), (63, cy), val, thick)
            cv2.line(img, (cx, 0), (cx, 63), val, thick)

        return cv2.resize(img, (self.img_size, self.img_size), interpolation=cv2.INTER_AREA)

    def _make_digit(self, digit: int) -> np.ndarray:
        canvas = np.zeros((64, 64), dtype=np.uint8)
        font_face = int(self.rng.choice(self.cv_fonts))
        scale = float(self.rng.uniform(1.05, 1.8))
        thickness = int(self.rng.integers(2, 5))

        text = str(digit)
        (tw, th), _ = cv2.getTextSize(text, font_face, scale, thickness)
        x = max(6, (64 - tw) // 2 + int(self.rng.integers(-4, 5)))
        y = min(56, (64 + th) // 2 + int(self.rng.integers(-4, 5)))
        brightness = int(self.rng.integers(190, 256))
        cv2.putText(canvas, text, (x, y), font_face, scale, brightness, thickness, cv2.LINE_AA)

        angle = float(self.rng.uniform(-10.0, 10.0))
        zoom = float(self.rng.uniform(0.92, 1.06))
        rot_mat = cv2.getRotationMatrix2D((32.0, 32.0), angle, zoom)
        canvas = cv2.warpAffine(canvas, rot_mat, (64, 64), borderValue=0)

        if self.rng.random() < 0.35:
            canvas = cv2.GaussianBlur(canvas, (3, 3), 0)

        return _center_blob_to_28x28(canvas, img_size=self.img_size)

    def __getitem__(self, idx: int):
        if idx < self.total_digits:
            digit = (idx % 9) + 1
            arr = self._make_digit(digit)
            label = digit
        else:
            arr = self._make_blank_or_line()
            label = 0

        tensor = torch.from_numpy(arr.astype(np.float32) / 255.0).unsqueeze(0)
        tensor = (tensor - 0.5) / 0.5
        return tensor, label


class CorrectionLogDataset(Dataset):
    """Loads verified cell samples from corrections_log.json when source images are available."""

    def __init__(self, log_path: str = "corrections_log.json", img_size: int = 28):
        self.samples: list[tuple[np.ndarray, int]] = []
        path = Path(log_path)
        if not path.exists():
            return

        records = json.loads(path.read_text(encoding="utf-8"))
        if not isinstance(records, list):
            return

        for rec in records:
            source = rec.get("source")
            grid = rec.get("grid")
            if not source or not grid or not Path(source).exists():
                continue
            img = cv2.imread(source, cv2.IMREAD_GRAYSCALE)
            if img is None or img.shape[0] < 90 or img.shape[1] < 90:
                continue
            warped = cv2.resize(img, (450, 450), interpolation=cv2.INTER_AREA)
            cell_px = 450 // 9
            for r in range(9):
                for c in range(9):
                    val = int(grid[r][c])
                    pad = int(cell_px * 0.20)
                    crop = warped[r * cell_px + pad:(r + 1) * cell_px - pad, c * cell_px + pad:(c + 1) * cell_px - pad]
                    bg_val = float(np.percentile(crop, 75))
                    thresh_val = int(max(0, min(254, bg_val - 30.0)))
                    _, bin_inv = cv2.threshold(crop, thresh_val, 255, cv2.THRESH_BINARY_INV)
                    centered = _center_blob_to_28x28(bin_inv, img_size=img_size)
                    self.samples.append((centered, val if 1 <= val <= 9 else 0))

    def __len__(self) -> int:
        return len(self.samples)

    def __getitem__(self, idx: int):
        img_arr, label = self.samples[idx]
        tensor = torch.from_numpy(img_arr.astype(np.float32) / 255.0).unsqueeze(0)
        tensor = (tensor - 0.5) / 0.5
        return tensor, label


def train_model(epochs: int = 8, batch_size: int = 128, lr: float = 1e-3, save_path: str = "sudoku_digit_cnn.pt", corrections_log_path: str = "corrections_log.json") -> None:
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")

    mnist_tfm = transforms.Compose([
        transforms.RandomRotation(10),
        transforms.RandomAffine(degrees=0, translate=(0.06, 0.06), scale=(0.92, 1.08)),
        transforms.ToTensor(),
        transforms.Normalize((0.5,), (0.5,)),
    ])

    mnist_full = datasets.MNIST(root="./data", train=True, download=True, transform=mnist_tfm)
    nonzero_indices = [i for i, (_, y) in enumerate(mnist_full) if y != 0]
    mnist_1_9 = torch.utils.data.Subset(mnist_full, nonzero_indices)

    datasets_list = [mnist_1_9, SyntheticSudokuCellsDataset(samples_per_digit=1300, blank_samples=9000)]
    hitl_ds = CorrectionLogDataset(log_path=corrections_log_path)
    if len(hitl_ds) > 0:
        datasets_list.extend([hitl_ds] * 4)

    train_dataset = ConcatDataset(datasets_list)
    loader = DataLoader(train_dataset, batch_size=batch_size, shuffle=True, num_workers=0)

    model = SudokuDigitCNN(num_classes=10).to(device)
    optimizer = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=1e-4)
    criterion = nn.CrossEntropyLoss()

    for epoch in range(1, epochs + 1):
        model.train()
        total_loss = 0.0
        correct = 0
        total = 0

        for x, y in loader:
            x, y = x.to(device), y.to(device)
            optimizer.zero_grad()
            logits = model(x)
            loss = criterion(logits, y)
            loss.backward()
            optimizer.step()

            total_loss += float(loss.item()) * x.size(0)
            correct += int((logits.argmax(dim=1) == y).sum().item())
            total += int(y.size(0))

        print(f"Epoch {epoch:02d}/{epochs:02d} | Loss: {total_loss / total:.4f} | Acc: {correct / total * 100:.2f}%")

    out_path = Path(save_path)
    torch.save(model.state_dict(), out_path)
    print(f"Saved trained weights to {out_path.resolve()}")

def fine_tune_from_logs(model_path: str = "sudoku_digit_cnn.pt", corrections_log_path: str = "corrections_log.json", epochs: int = 3, batch_size: int = 64, lr: float = 3e-4, replay_samples: int = 1800) -> bool:
    """Fine-tunes existing weights using logged HITL corrections plus a small replay mix."""
    hitl_ds = CorrectionLogDataset(log_path=corrections_log_path)
    if len(hitl_ds) == 0:
        return False

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model = SudokuDigitCNN(num_classes=10).to(device)
    ckpt = Path(model_path)
    if ckpt.exists():
        model.load_state_dict(torch.load(ckpt, map_location=device))

    # Light replay so fine-tuning adapts to corrections without forgetting other digits/blanks
    syn_replay = SyntheticSudokuCellsDataset(
        samples_per_digit=max(50, replay_samples // 12),
        blank_samples=max(200, replay_samples // 3),
        seed=123,
    )
    train_ds = ConcatDataset([hitl_ds] * 6 + [syn_replay])
    loader = DataLoader(train_ds, batch_size=batch_size, shuffle=True, num_workers=0)

    optimizer = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=1e-4)
    criterion = nn.CrossEntropyLoss()

    model.train()
    for epoch in range(1, epochs + 1):
        total_loss = 0.0
        correct = 0
        total = 0
        for x, y in loader:
            x, y = x.to(device), y.to(device)
            optimizer.zero_grad()
            logits = model(x)
            loss = criterion(logits, y)
            loss.backward()
            optimizer.step()

            total_loss += float(loss.item()) * x.size(0)
            correct += int((logits.argmax(dim=1) == y).sum().item())
            total += int(y.size(0))

        print(
            f"[Auto-Learn {epoch}/{epochs}] Loss: {total_loss / max(1, total):.4f} | "
            f"Acc: {correct / max(1, total) * 100:.2f}%"
        )

    torch.save(model.state_dict(), ckpt)
    return True