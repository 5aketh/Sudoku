import React from "react";
import {
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eye,
  Home,
  Pause,
  Play,
  Upload,
  X,
} from "lucide-react";

export default function Workbench({
  onBackHome,
  hasImage,
  mode,
  setMode,
  sourceLabel,
  uploadedPreviewUrl,
  statusBanner,
  isProcessingImage,
  onOpenFilePicker,
  onOpenWebcam,
  onStartSolver,
  onLogCorrection,
  showCandidates,
  onToggleCandidates,
  displayGrid,
  initialGrid,
  selectedCell,
  onSelectCell,
  focusCell,
  highlightRows,
  highlightCols,
  highlightBox,
  candidateMap,
  isValidPlacement,
  onGridKeyDown,
  onApplyDigit,
  steps,
  stepIdx,
  onPrevStep,
  onNextStep,
  autoPlaySteps,
  onToggleAutoPlay,
  activeStep,
}) {
  return (
    <div className="sport-view-enter w-full flex-1 px-4 sm:px-6 lg:px-10 py-6 space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackHome}
            className="w-10 h-10 rounded-xl bg-[#14161B] hover:bg-[#1E2128] border border-[#2E3442] hover:border-[#FF5A00] text-[#FF7A1A] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            title="Back to Landing"
            aria-label="Back to Landing"
          >
            <Home className="w-4 h-4" />
          </button>
          <div>
            <span className="sport-font-display text-[#FFFFFF] font-bold uppercase tracking-wide">
              Solver Workbench
            </span>
            {statusBanner && (
              <p className="text-xs text-slate-600 sport-font-mono">{statusBanner}</p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isProcessingImage}
            onClick={onOpenFilePicker}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#14161B] hover:bg-[#1E2128] text-white border border-[#2E3442] hover:border-[#FF5A00] text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer disabled:opacity-50"
          >
            <Upload className="w-4 h-4 text-[#FF7A1A]" />
            {isProcessingImage ? "Scanning..." : "Load Image"}
          </button>

          <button
            type="button"
            disabled={isProcessingImage}
            onClick={onOpenWebcam}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#14161B] hover:bg-[#1E2128] text-white border border-[#2E3442] hover:border-[#FF5A00] text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer disabled:opacity-50"
          >
            <Camera className="w-4 h-4 text-[#FF7A1A]" />
            Webcam
          </button>

          <button
            type="button"
            disabled={!hasImage}
            onClick={onLogCorrection}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold uppercase tracking-wider border transition-colors ${
              hasImage
                ? "bg-[#14161B] hover:bg-[#1E2128] text-white border-[#FF5A00] cursor-pointer"
                : "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed"
            }`}
          >
            <CheckCircle2 className="w-4 h-4 text-[#FF7A1A]" />
            Log Correction
          </button>
        </div>
      </div>

      <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Grid + (when image loaded in review mode) Number Panel on the right of the grid */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-sm space-y-4">
          {/* Wrap the button in a flex container justified to the end */}
          <div className="flex justify-end w-full">
            <button
              type="button"
              disabled={!hasImage}
              onClick={onToggleCandidates}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold uppercase tracking-wider border transition-colors ${
                !hasImage
                  ? "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed"
                  : showCandidates
                  ? "bg-[#090A0D] text-[#FF7A1A] border-[#FF5A00] cursor-pointer"
                  : "bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300 cursor-pointer"
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              Pencil Marks
            </button>
          </div>

          <div className="flex flex-col sm:flex-row items-center sm:items-stretch justify-center gap-4">
            <div
              tabIndex={0}
              onKeyDown={onGridKeyDown}
              aria-label="9 by 9 Sudoku Grid"
              className="w-full max-w-[460px] aspect-square grid grid-cols-9 grid-rows-9 border-[3px] border-[#090A0D] rounded-lg overflow-hidden bg-white focus:outline-none focus:ring-2 focus:ring-[#FF5A00] shadow-inner shrink-0"
            >
              {displayGrid.map((rowArr, r) =>
                rowArr.map((val, c) => {
                  const isSelected =
                    hasImage &&
                    mode === "review" &&
                    selectedCell &&
                    selectedCell[0] === r &&
                    selectedCell[1] === c;
                  const isFocus =
                    hasImage &&
                    mode === "solve" &&
                    focusCell &&
                    focusCell[0] === r &&
                    focusCell[1] === c;
                  const isRowHi = highlightRows.includes(r);
                  const isColHi = highlightCols.includes(c);
                  const isBoxHi =
                    highlightBox &&
                    highlightBox[0] === Math.floor(r / 3) &&
                    highlightBox[1] === Math.floor(c / 3);

                  const isClue = mode === "solve" ? initialGrid[r][c] !== 0 : true;
                  const conflict =
                    hasImage && val !== 0 && !isValidPlacement(displayGrid, r, c, val);

                  let cellBg = hasImage ? "bg-white" : "bg-slate-100/80";
                  if (isFocus) cellBg = "bg-[#FF5A00] text-white";
                  else if (isSelected) cellBg = "bg-[#FFE7D6]";
                  else if (isRowHi || isColHi) cellBg = "bg-[#FFF3EB]";
                  else if (isBoxHi) cellBg = "bg-orange-50/70";

                  const notes =
                    hasImage && showCandidates && val === 0 && candidateMap
                      ? Array.from(candidateMap.get(`${r},${c}`) || [])
                      : [];

                  return (
                    <button
                      key={`${r}-${c}`}
                      type="button"
                      disabled={!hasImage || mode !== "review"}
                      onClick={() => {
                        if (hasImage && mode === "review") onSelectCell([r, c]);
                      }}
                      className={`relative flex items-center justify-center select-none transition-colors ${cellBg} ${
                        c % 3 === 2 && c !== 8
                          ? "border-r-2 border-r-[#090A0D]"
                          : "border-r border-r-slate-300"
                      } ${
                        r % 3 === 2 && r !== 8
                          ? "border-b-2 border-b-[#090A0D]"
                          : "border-b border-b-slate-300"
                      } ${hasImage && mode === "review" ? "cursor-pointer" : "cursor-default"}`}
                    >
                      {hasImage && val !== 0 ? (
                        <span
                          className={`sport-font-mono text-lg sm:text-xl font-bold leading-none ${
                            isFocus
                              ? "text-white"
                              : conflict
                              ? "text-red-600 underline decoration-2"
                              : isClue
                              ? "text-[#090A0D]"
                              : "text-[#FF5A00]"
                          }`}
                        >
                          {val}
                        </span>
                      ) : notes.length > 0 ? (
                        <div className="grid grid-cols-3 gap-0 w-full h-full p-0.5 place-items-center text-[8px] sm:text-[9px] leading-none text-slate-500 sport-font-mono">
                          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
                            <span
                              key={d}
                              className={
                                notes.includes(d) ? "font-bold text-[#090A0D]" : "opacity-0"
                              }
                            >
                              {d}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </button>
                  );
                })
              )}
            </div>

            {hasImage && mode === "review" && (
              <div
                aria-label="Digit Number Panel"
                className="w-full sm:w-28 flex flex-col justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200"
              >
                <div className="text-[11px] font-bold text-slate-500 sport-font-mono text-center">
                  {selectedCell ? `R${selectedCell[0] + 1}C${selectedCell[1] + 1}` : "—"}
                </div>

                <div className="grid grid-cols-5 sm:grid-cols-2 gap-1.5 flex-1 content-center">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => onApplyDigit(d)}
                      className="h-10 rounded-lg bg-[#090A0D] hover:bg-[#FF5A00] text-white hover:text-[#090A0D] font-bold text-sm sport-font-mono transition-colors cursor-pointer"
                    >
                      {d}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => onApplyDigit(0)}
                    title="Clear Cell"
                    aria-label="Clear Cell"
                    className="h-10 rounded-lg bg-slate-200 hover:bg-slate-300 text-[#090A0D] font-bold text-xs sport-font-mono flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="text-[10px] text-slate-400 sport-font-mono text-center hidden sm:block">
                  Keys 1–9 / 0
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Source Preview + Play Button below it / Step Inspector */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm space-y-4">
          {!hasImage ? (
            <div className="space-y-4">
              <h2 className="sport-font-display text-2xl font-bold uppercase text-[#090A0D]">
                Awaiting Sudoku Image
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Upload an image or capture a live webcam frame to load a grid for editing and
                step-by-step solving.
              </p>
            </div>
          ) : mode === "review" ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="sport-font-display text-xl font-bold uppercase text-[#090A0D]">
                  Source Preview
                </h2>
                <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded bg-slate-100 text-slate-700 sport-font-mono">
                  Review
                </span>
              </div>

              {uploadedPreviewUrl ? (
                <img
                  src={uploadedPreviewUrl}
                  alt="Captured Sudoku source"
                  className="w-full max-h-56 object-contain rounded-xl bg-[#090A0D] border border-slate-200"
                />
              ) : (
                <div className="h-44 rounded-xl bg-slate-100 border border-dashed border-slate-300 flex items-center justify-center text-xs text-slate-500 sport-font-mono">
                  No image preview available
                </div>
              )}

              <button
                type="button"
                disabled={isProcessingImage}
                onClick={onStartSolver}
                className="sport-clip-chamfer w-full inline-flex items-center justify-center gap-2 px-5 py-3 bg-[#FF5A00] hover:bg-[#FF7A1A] text-[#090A0D] font-bold text-xs uppercase tracking-wider shadow-md shadow-[#FF5A00]/20 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Play className="w-4 h-4 fill-current" />
                Play
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#FF5A00] sport-font-mono">
                  {steps.length > 0
                    ? `Step ${Math.max(1, stepIdx + 1)} of ${steps.length}`
                    : "No Steps"}
                </span>
                <button
                  type="button"
                  onClick={() => setMode("review")}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#090A0D] text-xs font-bold uppercase tracking-wider cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Edit Grid
                </button>
              </div>

              {activeStep ? (
                <div className="space-y-3">
                  <h2 className="sport-font-display text-xl sm:text-2xl font-bold uppercase text-[#090A0D]">
                    {activeStep.technique}
                  </h2>
                  <div className="p-4 rounded-xl bg-[#090A0D] text-[#E6EAF2] text-xs sm:text-sm whitespace-pre-line leading-relaxed sport-font-mono border border-[#262A34]">
                    {activeStep.explanation}
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-slate-100 text-sm text-slate-700">
                  No steps available for this board state.
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={stepIdx <= 0}
                    onClick={onPrevStep}
                    className={`inline-flex items-center gap-1 px-3.5 py-2 rounded-xl text-xs font-bold uppercase tracking-wider border ${
                      stepIdx > 0
                        ? "bg-white hover:bg-slate-100 text-[#090A0D] border-slate-300 cursor-pointer"
                        : "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed"
                    }`}
                  >
                    <ChevronLeft className="w-4 h-4" />
                    Previous
                  </button>

                  <button
                    type="button"
                    disabled={stepIdx >= steps.length - 1}
                    onClick={onNextStep}
                    className={`inline-flex items-center gap-1 px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider ${
                      stepIdx < steps.length - 1
                        ? "bg-[#FF5A00] hover:bg-[#FF7A1A] text-[#090A0D] cursor-pointer"
                        : "bg-slate-200 text-slate-400 cursor-not-allowed"
                    }`}
                  >
                    Next Step
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={steps.length === 0 || stepIdx >= steps.length - 1}
                  onClick={onToggleAutoPlay}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold uppercase tracking-wider border ${
                    steps.length > 0 && stepIdx < steps.length - 1
                      ? "bg-[#090A0D] text-white border-[#090A0D] hover:border-[#FF5A00] cursor-pointer"
                      : "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed"
                  }`}
                >
                  {autoPlaySteps ? (
                    <>
                      <Pause className="w-3.5 h-3.5 text-[#FF7A1A]" />
                      Pause
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 text-[#FF7A1A]" />
                      Auto-Play
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}