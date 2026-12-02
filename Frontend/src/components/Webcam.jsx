import React, { useEffect, useRef, useState } from "react";
import { Camera, ScanLine, X } from "lucide-react";

const API_BASE = "http://localhost:8000";

function findGridCornersInGray(gray, width, height) {
  const hEnergy = new Float32Array(height);
  const vEnergy = new Float32Array(width);

  for (let y = 1; y < height - 1; y++) {
    let rowSum = 0;
    const yOff = y * width;
    for (let x = 1; x < width - 1; x++) {
      const idx = yOff + x;
      const gx = Math.abs(gray[idx + 1] - gray[idx - 1]);
      const gy = Math.abs(gray[idx + width] - gray[idx - width]);
      rowSum += gy;
      vEnergy[x] += gx;
    }
    hEnergy[y] = rowSum;
  }

  const smooth1D = (arr) => {
    const out = new Float32Array(arr.length);
    for (let i = 1; i < arr.length - 1; i++) {
      out[i] = arr[i - 1] * 0.25 + arr[i] * 0.5 + arr[i + 1] * 0.25;
    }
    return out;
  };

  const hProf = smooth1D(hEnergy);
  const vProf = smooth1D(vEnergy);

  const minSpan = Math.floor(Math.min(width, height) * 0.25);
  const maxSpan = Math.floor(Math.min(width, height) * 0.92);

  const scoreAxis = (prof, start, span) => {
    const end = start + span;
    if (start < 2 || end >= prof.length - 2) return -1;

    const outerScore = prof[start] + prof[end];
    if (outerScore <= 0) return -1;

    let internalSum = 0;
    const step = span / 9;
    for (let i = 1; i < 9; i++) {
      const idx = Math.round(start + i * step);
      internalSum += prof[idx];
    }

    return outerScore * 1.4 + internalSum * 0.65;
  };

  let best = null;

  for (let span = minSpan; span <= maxSpan; span += 4) {
    for (let top = 2; top + span < height - 2; top += 3) {
      const hScore = scoreAxis(hProf, top, span);
      if (hScore <= 0) continue;

      for (let left = 2; left + span < width - 2; left += 3) {
        const vScore = scoreAxis(vProf, left, span);
        if (vScore <= 0) continue;

        const total = hScore + vScore;
        if (!best || total > best.total) {
          best = {
            total,
            left,
            top,
            right: left + span,
            bottom: top + span,
          };
        }
      }
    }
  }

  if (!best) return null;

  return [
    { x: best.left / width, y: best.top / height },
    { x: best.right / width, y: best.top / height },
    { x: best.right / width, y: best.bottom / height },
    { x: best.left / width, y: best.bottom / height },
  ];
}

function smoothQuad(prevQuad, nextQuad, alpha = 0.4) {
  if (!nextQuad || nextQuad.length !== 4) return null;
  if (!prevQuad || prevQuad.length !== 4) return nextQuad;
  return nextQuad.map((pt, i) => ({
    x: prevQuad[i].x + (pt.x - prevQuad[i].x) * alpha,
    y: prevQuad[i].y + (pt.y - prevQuad[i].y) * alpha,
  }));
}

function videoNormToCanvasPt(pt, videoW, videoH, canvasW, canvasH) {
  if (!videoW || !videoH) {
    return { x: pt.x * canvasW, y: pt.y * canvasH };
  }
  const videoAspect = videoW / videoH;
  const canvasAspect = canvasW / canvasH;

  let drawW = canvasW;
  let drawH = canvasH;
  let offsetX = 0;
  let offsetY = 0;

  if (videoAspect > canvasAspect) {
    drawH = canvasH;
    drawW = canvasH * videoAspect;
    offsetX = (canvasW - drawW) / 2;
  } else {
    drawW = canvasW;
    drawH = canvasW / videoAspect;
    offsetY = (canvasH - drawH) / 2;
  }

  return {
    x: offsetX + pt.x * drawW,
    y: offsetY + pt.y * drawH,
  };
}

export default function WebcamModal({
  isOpen,
  error,
  videoRef,
  onClose,
  onCapture,
}) {
  const overlayRef = useRef(null);
  const sampleCanvasRef = useRef(null);
  const quadRef = useRef(null);
  const missCountRef = useRef(0);
  const [gridLocked, setGridLocked] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [captureError, setCaptureError] = useState("");

  useEffect(() => {
    if (!isOpen || error) {
      quadRef.current = null;
      missCountRef.current = 0;
      setGridLocked(false);
      setCaptureError("");
      setSubmitting(false);
      return;
    }

    if (!sampleCanvasRef.current) {
      sampleCanvasRef.current = document.createElement("canvas");
    }
    const sampleCanvas = sampleCanvasRef.current;
    const sampleCtx = sampleCanvas.getContext("2d", { willReadFrequently: true });

    let animId = null;
    let frame = 0;

    const loop = () => {
      const video = videoRef?.current;
      const overlay = overlayRef.current;

      if (video && overlay && video.readyState >= 2) {
        const rect = video.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        const cw = Math.max(1, Math.round(rect.width * dpr));
        const ch = Math.max(1, Math.round(rect.height * dpr));

        if (overlay.width !== cw || overlay.height !== ch) {
          overlay.width = cw;
          overlay.height = ch;
        }

        const vidW = video.videoWidth || 16;
        const vidH = video.videoHeight || 9;

        if (frame % 2 === 0 && sampleCtx) {
          const sw = 160;
          const sh = Math.max(90, Math.round((vidH / vidW) * sw));
          sampleCanvas.width = sw;
          sampleCanvas.height = sh;
          sampleCtx.drawImage(video, 0, 0, sw, sh);

          const rgba = sampleCtx.getImageData(0, 0, sw, sh).data;
          const gray = new Uint8Array(sw * sh);
          for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
            gray[i] = 0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2];
          }

          const detected = findGridCornersInGray(gray, sw, sh);
          if (detected) {
            missCountRef.current = 0;
            quadRef.current = smoothQuad(quadRef.current, detected, 0.4);
            setGridLocked(true);
          } else {
            missCountRef.current += 1;
            if (missCountRef.current > 3) {
              quadRef.current = null;
              setGridLocked(false);
            }
          }
        }
        frame++;

        const ctx = overlay.getContext("2d");
        ctx.clearRect(0, 0, cw, ch);

        const quad = quadRef.current;
        if (quad) {
          const pts = quad.map((pt) =>
            videoNormToCanvasPt(pt, vidW, vidH, cw, ch)
          );

          ctx.save();
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i < pts.length; i++) {
            ctx.lineTo(pts[i].x, pts[i].y);
          }
          ctx.closePath();
          ctx.strokeStyle = "#FF5A00";
          ctx.lineWidth = 2.5 * dpr;
          ctx.stroke();

          pts.forEach((pt) => {
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 6 * dpr, 0, Math.PI * 2);
            ctx.fillStyle = "#FF5A00";
            ctx.fill();
            ctx.lineWidth = 2 * dpr;
            ctx.strokeStyle = "#FFFFFF";
            ctx.stroke();
          });
          ctx.restore();
        }
      }

      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => {
      if (animId) cancelAnimationFrame(animId);
    };
  }, [isOpen, error, videoRef]);

  const handleSnapAndDetect = async () => {
    const video = videoRef?.current;
    if (!video || video.readyState < 2 || submitting) return;

    setSubmitting(true);
    setCaptureError("");

    try {
      const vw = video.videoWidth;
      const vh = video.videoHeight;

      let sx = 0;
      let sy = 0;
      let sw = vw;
      let sh = vh;

      const quad = quadRef.current;
      if (quad && quad.length === 4) {
        const xs = quad.map((p) => p.x * vw);
        const ys = quad.map((p) => p.y * vh);
        const minX = Math.min(...xs);
        const maxX = Math.max(...xs);
        const minY = Math.min(...ys);
        const maxY = Math.max(...ys);

        const padX = (maxX - minX) * 0.06;
        const padY = (maxY - minY) * 0.06;

        sx = Math.max(0, Math.floor(minX - padX));
        sy = Math.max(0, Math.floor(minY - padY));
        sw = Math.min(vw - sx, Math.ceil(maxX - minX + padX * 2));
        sh = Math.min(vh - sy, Math.ceil(maxY - minY + padY * 2));
      }

      const cropCanvas = document.createElement("canvas");
      cropCanvas.width = Math.max(1, sw);
      cropCanvas.height = Math.max(1, sh);
      const ctx = cropCanvas.getContext("2d");
      ctx.drawImage(video, sx, sy, sw, sh, 0, 0, cropCanvas.width, cropCanvas.height);

      const blob = await new Promise((resolve) =>
        cropCanvas.toBlob(resolve, "image/jpeg", 0.92)
      );
      if (!blob) {
        throw new Error("Failed to encode cropped webcam frame.");
      }

      const formData = new FormData();
      formData.append("file", blob, "webcam_grid.jpg");

      const res = await fetch(`${API_BASE}/api/process-image`, {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        throw new Error(`Backend returned ${res.status}`);
      }

      const data = await res.json();
      if (typeof onCapture === "function") {
        onCapture(data, blob);
      }
      if (typeof onClose === "function") {
        onClose();
      }
    } catch (err) {
      setCaptureError(err?.message || "Failed to process cropped frame.");
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const activeError = error || captureError;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-xl rounded-2xl bg-[#14161B] text-white border border-[#2C313E] overflow-hidden shadow-2xl">
        <div className="px-5 py-3.5 border-b border-[#262A34] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Camera className="w-4 h-4 text-[#FF5A00]" />
            <span className="sport-font-display text-base font-bold uppercase tracking-wide">
              Webcam Grid Capture
            </span>
            <span
              className={`inline-flex items-center gap-1 text-[11px] sport-font-mono px-2 py-0.5 rounded border ${
                gridLocked
                  ? "bg-[#FF5A00]/15 text-[#FF9E57] border-[#FF5A00]/50"
                  : "bg-[#1E2128] text-[#9BA2B2] border-[#2E3442]"
              }`}
            >
              <ScanLine className="w-3 h-3" />
              {gridLocked ? "Grid Detected" : "Scanning"}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Webcam Modal"
            className="p-1 rounded-lg text-[#9BA2B2] hover:text-white hover:bg-[#1E2128] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {activeError ? (
            <div className="p-4 rounded-xl bg-red-950/60 border border-red-500/40 text-sm text-red-200">
              {activeError}
            </div>
          ) : (
            <div className="relative rounded-xl overflow-hidden bg-black aspect-video border border-[#2A2E39]">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover"
              />
              <canvas
                ref={overlayRef}
                className="pointer-events-none absolute inset-0 w-full h-full"
              />
            </div>
          )}

          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-[#090A0D] hover:bg-[#1E2128] text-white border border-[#2E3442] text-xs font-bold uppercase tracking-wider cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={Boolean(error) || submitting}
              onClick={handleSnapAndDetect}
              className="sport-clip-chamfer inline-flex items-center gap-2 px-5 py-2.5 bg-[#FF5A00] hover:bg-[#FF7A1A] text-[#090A0D] text-xs font-bold uppercase tracking-wider cursor-pointer disabled:opacity-40"
            >
              <Camera className="w-4 h-4" />
              {submitting ? "Detecting..." : "Snap & Detect"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}