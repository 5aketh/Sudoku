import React from "react";
import { ShieldAlert } from "lucide-react";

export default function NotFound404View({ requestedPath, onNavigate }) {
  return (
    <div className="sport-view-enter w-full flex-1 flex items-center justify-center px-4 sm:px-8 lg:px-14 py-12 bg-[#090A0D] text-white">
      <div className="w-full max-w-2xl rounded-2xl bg-[#14161B] border border-[#2A2E39] p-8 sm:p-10 text-center space-y-5 shadow-2xl">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded bg-[#090A0D] border border-[#FF5A00]/60 text-[#FF7A1A] text-xs font-bold uppercase tracking-wider sport-font-mono">
          <ShieldAlert className="w-4 h-4" />
          Error 404 • Coordinate Out of Bounds
        </div>

        <div className="sport-font-display text-6xl sm:text-7xl font-bold tracking-tight text-white">
          4<span className="text-[#FF5A00]">0</span>4
        </div>

        <h1 className="sport-font-display text-2xl sm:text-3xl font-bold uppercase">
          Page Not Found on This Grid
        </h1>

        <p className="text-sm text-[#A9B0C0] max-w-lg mx-auto leading-relaxed">
          No active view matched{" "}
          <span className="px-2 py-0.5 rounded bg-[#090A0D] text-[#FF7A1A] sport-font-mono text-xs">
            {requestedPath}
          </span>
          . Return to the 3D landing stage or jump straight into the Sudoku solver workbench.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => onNavigate("/")}
            className="sport-clip-chamfer px-5 py-3 bg-[#FF5A00] hover:bg-[#FF7A1A] text-[#090A0D] font-bold text-xs uppercase tracking-wider cursor-pointer"
          >
            Return Home
          </button>
          <button
            type="button"
            onClick={() => onNavigate("/solver")}
            className="px-5 py-3 rounded-xl bg-[#090A0D] hover:bg-[#1E2128] text-white border border-[#2E3442] font-semibold text-xs uppercase tracking-wider cursor-pointer"
          >
            Open Solver Workbench
          </button>
        </div>
      </div>
    </div>
  );
}