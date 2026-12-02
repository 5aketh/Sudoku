from pathlib import Path
from typing import Any
import uuid
import cv2
import numpy as np
from fastapi import FastAPI, File, Form, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from engine import SudokuEngine
from model import train_model

MODEL_PATH = Path("sudoku_digit_cnn.pt")
LOG_PATH = Path("corrections_log.json")
CAPTURES_DIR = Path("captures")
CAPTURES_DIR.mkdir(exist_ok=True)

if not MODEL_PATH.exists():
    train_model(save_path=str(MODEL_PATH), corrections_log_path=str(LOG_PATH))

engine = SudokuEngine(model_path=str(MODEL_PATH), corrections_log_path=str(LOG_PATH))
if engine.auto_learn_if_needed():
    print("Auto-learned from existing corrections_log.json on startup.")

app = FastAPI(title="Sudoku Vision & Solver API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class CorrectionPayload(BaseModel):
    grid: list[list[int]]
    source_label: str = "react_client"


class SolvePayload(BaseModel):
    grid: list[list[int]]


def _serialize_steps(raw_steps: list[dict[str, Any]]) -> list[dict[str, Any]]:
    serialized: list[dict[str, Any]] = []
    for step in raw_steps or []:
        box_val = step.get("box")
        serialized.append({
            "row": int(step["row"]),
            "col": int(step["col"]),
            "val": int(step["val"]),
            "technique": str(step.get("technique", "")),
            "explanation": str(step.get("explanation", "")),
            "highlightRows": [int(r) for r in (step.get("highlight_rows") or [])],
            "highlightCols": [int(c) for c in (step.get("highlight_cols") or [])],
            "box": [int(box_val[0]), int(box_val[1])] if box_val is not None else None,
        })
    return serialized


@app.get("/health")
def health():
    return {"status": "ok", "device": str(engine.device)}


@app.post("/api/process-image")
async def process_image(
    file: UploadFile = File(...),
    angle_deg: float = Form(0.0),
    scale: float = Form(1.0),
):
    raw_bytes = await file.read()
    np_arr = np.frombuffer(raw_bytes, np.uint8)
    frame = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
    if frame is None:
        return {"error": "Invalid or unreadable image file."}

    grid, warped = engine.process_image(frame=frame, angle_deg=angle_deg, scale=scale)
    snap_path = CAPTURES_DIR / f"web_{uuid.uuid4().hex[:8]}.png"
    cv2.imwrite(str(snap_path), warped)

    return {
        "grid": grid.tolist(),
        "source_label": str(snap_path),
    }


@app.post("/api/solve")
def solve_grid(payload: SolvePayload):
    arr = np.array(payload.grid, dtype=int)
    raw_steps = engine.generate_human_steps(arr)
    return {"steps": _serialize_steps(raw_steps)}


@app.post("/api/log-correction")
def log_correction(payload: CorrectionPayload):
    arr = np.array(payload.grid, dtype=int)
    engine.log_correction(arr, source_label=payload.source_label)
    learned = engine.auto_learn_if_needed()
    return {
        "logged": True,
        "auto_learned": learned,
        "source_label": payload.source_label,
    }