import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { STORAGE_CORRECTIONS_KEY, normalizeRoutePath } from "./routes";
import Styler from "./components/Styler";
import LandingView from "./components/Landing";
import Workbench from "./components/Workbench";
import NotFound404View from "./components/404";
import WebcamModal from "./components/Webcam";

const API_BASE_URL = "http://localhost:8000";

const createEmptyGrid = () => Array.from({ length: 9 }, () => Array(9).fill(0));

const cloneGrid = (grid) => grid.map((row) => [...row]);

const sanitizeGrid = (raw) => {
  if (!Array.isArray(raw) || raw.length !== 9) return null;
  return raw.map((row) => {
    if (!Array.isArray(row) || row.length !== 9) return Array(9).fill(0);
    return row.map((val) => {
      const n = Number(val);
      return Number.isInteger(n) && n >= 1 && n <= 9 ? n : 0;
    });
  });
};

const isValidPlacement = (grid, r, c, val) => {
  if (!val) return true;
  for (let i = 0; i < 9; i++) {
    if (i !== c && grid[r][i] === val) return false;
    if (i !== r && grid[i][c] === val) return false;
  }
  const br = Math.floor(r / 3) * 3;
  const bc = Math.floor(c / 3) * 3;
  for (let i = br; i < br + 3; i++) {
    for (let j = bc; j < bc + 3; j++) {
      if ((i !== r || j !== c) && grid[i][j] === val) return false;
    }
  }
  return true;
};

const dataUrlToBlob = (dataUrl) => {
  const [header, base64] = dataUrl.split(",");
  const mime = header?.match(/:(.*?);/)?.[1] || "image/png";
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
};

const readStoredLogs = () => {
  try {
    const raw = localStorage.getItem(STORAGE_CORRECTIONS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const resolveRouteState = (rawPath) => {
  const clean = normalizeRoutePath(rawPath);
  if (clean === "/") return { view: "landing", path: "/" };
  if (clean === "/solver") return { view: "solver", path: "/solver" };
  return { view: "404", path: clean };
};

export default function App() {
  const [routeState, setRouteState] = useState(() =>
    resolveRouteState(window.location.pathname || "/")
  );

  const navigateTo = useCallback((targetPath) => {
    const clean = normalizeRoutePath(targetPath);
    try {
      window.history.pushState({}, "", clean);
    } catch {
      // Ignore sandboxed history restrictions
    }
    setRouteState(resolveRouteState(clean));
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setRouteState(resolveRouteState(window.location.pathname || "/"));
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const [hasImage, setHasImage] = useState(false);
  const [mode, setMode] = useState("review");
  const [sourceLabel, setSourceLabel] = useState("");
  const [uploadedPreviewUrl, setUploadedPreviewUrl] = useState("");
  const [initialGrid, setInitialGrid] = useState(createEmptyGrid);
  const [editableGrid, setEditableGrid] = useState(createEmptyGrid);
  const [selectedCell, setSelectedCell] = useState(null);
  const [isProcessingImage, setIsProcessingImage] = useState(false);
  const [isSolving, setIsSolving] = useState(false);

  const [steps, setSteps] = useState([]);
  const [stepIdx, setStepIdx] = useState(-1);
  const [autoPlaySteps, setAutoPlaySteps] = useState(false);

  const [webcamOpen, setWebcamOpen] = useState(false);
  const [webcamError, setWebcamError] = useState("");
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const fileInputRef = useRef(null);

  const [correctionsLog, setCorrectionsLog] = useState(readStoredLogs);
  const [statusBanner, setStatusBanner] = useState(
    "Waiting for image upload or webcam capture."
  );

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CORRECTIONS_KEY, JSON.stringify(correctionsLog));
    } catch {
      // Ignore storage quota errors
    }
  }, [correctionsLog]);

  useEffect(() => {
    if (!autoPlaySteps || mode !== "solve" || stepIdx >= steps.length - 1) {
      if (autoPlaySteps && stepIdx >= steps.length - 1) setAutoPlaySteps(false);
      return;
    }
    const id = setTimeout(() => {
      setStepIdx((prev) => Math.min(steps.length - 1, prev + 1));
    }, 950);
    return () => clearTimeout(id);
  }, [autoPlaySteps, mode, stepIdx, steps.length]);

  const sendImageToBackend = useCallback(async (blobOrFile, label, previewUrl) => {
    setIsProcessingImage(true);
    try {
      const formData = new FormData();
      formData.append("file", blobOrFile, label || "sudoku.png");

      const res = await fetch(`${API_BASE_URL}/api/process-image`, {
        method: "POST",
        body: formData,
      });
      if (!res.ok) {
        throw new Error(`Request failed (${res.status})`);
      }

      const payload = await res.json();
      const detectedGrid = sanitizeGrid(payload?.grid) || createEmptyGrid();
      const backendSteps = Array.isArray(payload?.steps) ? payload.steps : [];

      setInitialGrid(cloneGrid(detectedGrid));
      setEditableGrid(cloneGrid(detectedGrid));
      setSourceLabel(payload?.source_label || label || "capture");
      if (previewUrl) setUploadedPreviewUrl(previewUrl);
      setHasImage(true);
      setSelectedCell([0, 0]);
      setSteps(backendSteps);
      setStepIdx(backendSteps.length > 0 ? 0 : -1);
      setMode(backendSteps.length > 0 ? "solve" : "review");
      setAutoPlaySteps(false);
      setStatusBanner(
        backendSteps.length > 0
          ? `Received ${backendSteps.length} steps.`
          : `Loaded grid from ${label || "capture"}.`
      );
    } catch (err) {
      setStatusBanner(err?.message || "Failed to reach backend.");
    } finally {
      setIsProcessingImage(false);
    }
  }, []);

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await sendImageToBackend(file, file.name, URL.createObjectURL(file));
  };

  const stopWebcamStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  const openWebcamModal = async () => {
    setWebcamError("");
    setWebcamOpen(true);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Webcam API is unavailable in this browser context.");
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
    } catch (err) {
      setWebcamError(err?.message || "Unable to access camera.");
    }
  };

  const closeWebcamModal = useCallback(() => {
    stopWebcamStream();
    setWebcamOpen(false);
    setWebcamError("");
  }, [stopWebcamStream]);

  useEffect(() => {
    return () => stopWebcamStream();
  }, [stopWebcamStream]);

  const captureWebcamFrame = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    const dataUrl = canvas.toDataURL("image/png");
    const blob = dataUrlToBlob(dataUrl);
    closeWebcamModal();
    await sendImageToBackend(blob, `webcam_${Date.now()}.png`, dataUrl);
  };

  const handleStartSolver = async () => {
    if (!hasImage || isSolving) return;
    const gridToSolve = mode === "solve" ? initialGrid : editableGrid;
    setIsSolving(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/solve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ grid: gridToSolve }),
      });
      if (!res.ok) {
        throw new Error(`Solve failed (${res.status})`);
      }
      const payload = await res.json();
      const backendSteps = Array.isArray(payload?.steps) ? payload.steps : [];
      setInitialGrid(cloneGrid(gridToSolve));
      setSteps(backendSteps);
      setStepIdx(backendSteps.length > 0 ? 0 : -1);
      setMode("solve");
      setAutoPlaySteps(false);
      setStatusBanner(
        backendSteps.length > 0
          ? `Received ${backendSteps.length} steps.`
          : "No steps returned."
      );
    } catch (err) {
      setStatusBanner(err?.message || "Failed to fetch steps.");
    } finally {
      setIsSolving(false);
    }
  };

  const handleLogCorrection = async () => {
    if (!hasImage) return;
    const entry = {
      id: `corr_${Date.now()}`,
      timestamp: new Date().toISOString(),
      source: sourceLabel || "captured_image",
      grid: cloneGrid(editableGrid),
    };
    const nextLog = [...correctionsLog, entry];
    setCorrectionsLog(nextLog);

    try {
      await fetch(`${API_BASE_URL}/api/log-correction`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          grid: editableGrid,
          source_label: entry.source,
        }),
      });
    } catch {
      // Keep local entry
    }

    setStatusBanner(`Logged correction #${nextLog.length}.`);
  };

  const handleExportLogsJson = () => {
    const blob = new Blob([JSON.stringify(correctionsLog, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "corrections_log.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleClearLogs = () => {
    setCorrectionsLog([]);
    setStatusBanner("Cleared corrections log.");
  };

  const {
    displayGrid,
    highlightRows,
    highlightCols,
    highlightBox,
    focusCell,
    activeStep,
  } = useMemo(() => {
    if (!hasImage) {
      return {
        displayGrid: createEmptyGrid(),
        highlightRows: [],
        highlightCols: [],
        highlightBox: null,
        focusCell: null,
        activeStep: null,
      };
    }

    if (mode === "review") {
      return {
        displayGrid: editableGrid,
        highlightRows: [],
        highlightCols: [],
        highlightBox: null,
        focusCell: selectedCell,
        activeStep: null,
      };
    }

    const b = cloneGrid(initialGrid);
    if (stepIdx >= 0 && stepIdx < steps.length) {
      for (let i = 0; i <= stepIdx; i++) {
        const s = steps[i];
        if (
          Number.isInteger(s?.row) &&
          Number.isInteger(s?.col) &&
          Number.isInteger(s?.val)
        ) {
          b[s.row][s.col] = s.val;
        }
      }
      const cur = steps[stepIdx];
      return {
        displayGrid: b,
        highlightRows: cur.highlightRows || [],
        highlightCols: cur.highlightCols || [],
        highlightBox: cur.box || null,
        focusCell: [cur.row, cur.col],
        activeStep: cur,
      };
    }

    return {
      displayGrid: b,
      highlightRows: [],
      highlightCols: [],
      highlightBox: null,
      focusCell: null,
      activeStep: null,
    };
  }, [editableGrid, hasImage, initialGrid, mode, selectedCell, stepIdx, steps]);

  const applyDigitToSelectedCell = useCallback(
    (digit) => {
      if (!hasImage || mode !== "review" || !selectedCell) return;
      const [r, c] = selectedCell;
      setEditableGrid((prev) => {
        const next = cloneGrid(prev);
        next[r][c] = digit;
        return next;
      });
    },
    [hasImage, mode, selectedCell]
  );

  const handleGridKeyDown = (e) => {
    if (!hasImage || mode !== "review" || !selectedCell) return;
    const [r, c] = selectedCell;

    if (e.key >= "1" && e.key <= "9") {
      e.preventDefault();
      applyDigitToSelectedCell(Number(e.key));
    } else if (e.key === "0" || e.key === "Backspace" || e.key === "Delete" || e.key === " ") {
      e.preventDefault();
      applyDigitToSelectedCell(0);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedCell([(r + 8) % 9, c]);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedCell([(r + 1) % 9, c]);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      setSelectedCell([r, (c + 8) % 9]);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      setSelectedCell([r, (c + 1) % 9]);
    }
  };

  return (
    <div className="sport-font-body min-h-dvh w-full flex flex-col bg-[#000000] text-[#090A0D] selection:bg-[#FF5A00] selection:text-white">
      <Styler />

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
      />

      <main className="w-full flex-1 flex flex-col">
        {routeState.view === "landing" && <LandingView onNavigate={navigateTo} />}

        {routeState.view === "solver" && (
          <Workbench
            onBackHome={() => navigateTo("/")}
            hasImage={hasImage}
            mode={mode}
            setMode={(nextMode) => {
              setAutoPlaySteps(false);
              setMode(nextMode);
            }}
            sourceLabel={sourceLabel}
            uploadedPreviewUrl={uploadedPreviewUrl}
            statusBanner={statusBanner}
            isProcessingImage={isProcessingImage || isSolving}
            onOpenFilePicker={() => fileInputRef.current?.click()}
            onOpenWebcam={openWebcamModal}
            onStartSolver={handleStartSolver}
            onLogCorrection={handleLogCorrection}
            displayGrid={displayGrid}
            initialGrid={initialGrid}
            selectedCell={selectedCell}
            onSelectCell={setSelectedCell}
            focusCell={focusCell}
            highlightRows={highlightRows}
            highlightCols={highlightCols}
            highlightBox={highlightBox}
            isValidPlacement={isValidPlacement}
            onGridKeyDown={handleGridKeyDown}
            onApplyDigit={applyDigitToSelectedCell}
            steps={steps}
            stepIdx={stepIdx}
            onPrevStep={() => {
              setAutoPlaySteps(false);
              setStepIdx((prev) => Math.max(0, prev - 1));
            }}
            onNextStep={() => {
              setAutoPlaySteps(false);
              setStepIdx((prev) => Math.min(steps.length - 1, prev + 1));
            }}
            autoPlaySteps={autoPlaySteps}
            onToggleAutoPlay={() => setAutoPlaySteps((prev) => !prev)}
            activeStep={activeStep}
            correctionsLog={correctionsLog}
            onExportLogs={handleExportLogsJson}
            onClearLogs={handleClearLogs}
          />
        )}

        {routeState.view === "404" && (
          <NotFound404View requestedPath={routeState.path} onNavigate={navigateTo} />
        )}
      </main>

      <WebcamModal
        isOpen={webcamOpen}
        error={webcamError}
        videoRef={videoRef}
        onClose={closeWebcamModal}
        onCapture={captureWebcamFrame}
      />
    </div>
  );
}