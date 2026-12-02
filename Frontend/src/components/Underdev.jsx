import React from "react";
import { Play, Wrench } from "lucide-react";
import { PLANNED_ROUTES } from "../routes";

export default function UnderDevelopmentView({ meta, requestedPath, onNavigate, onUnderDev }) {
  const info = meta || {
    title: "Module Under Development",
    code: "MOD-DEV-00",
    phase: "Roadmap Queue",
    progress: 15,
    summary:
      "This feature is actively being engineered for Sudoku Vision PRO and is not yet available in production.",
  };

  return (
    <div className="sport-view-enter w-full flex-1 px-4 sm:px-8 lg:px-14 py-10 bg-[#F4F6F9] space-y-6">
      <div className="w-full rounded-2xl bg-[#090A0D] text-white border border-[#2A2E39] p-6 sm:p-10 shadow-xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded bg-[#14161B] border border-[#FF5A00]/60 text-[#FF7A1A] text-xs font-bold uppercase tracking-wider sport-font-mono">
            <Wrench className="w-3.5 h-3.5" />
            Under Development • {info.code}
          </span>
          <span className="text-xs text-[#9BA2B2] sport-font-mono">
            Route: <strong className="text-white">{requestedPath}</strong> • {info.phase}
          </span>
        </div>

        <div className="space-y-2">
          <h1 className="sport-font-display text-3xl sm:text-4xl font-bold uppercase tracking-tight">
            {info.title}
          </h1>
          <p className="text-sm sm:text-base text-[#C4C9D4] max-w-3xl leading-relaxed">
            {info.summary}
          </p>
        </div>

        <div className="space-y-2 max-w-xl">
          <div className="flex justify-between text-xs sport-font-mono uppercase tracking-wider text-[#9BA2B2]">
            <span>Build Progress</span>
            <span className="text-[#FF7A1A] font-bold">{info.progress}%</span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-[#14161B] overflow-hidden border border-[#262A34]">
            <div
              style={{ width: `${Math.min(100, Math.max(5, info.progress))}%` }}
              className="h-full bg-gradient-to-r from-[#FF5A00] to-[#FF7A1A] rounded-full"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => onNavigate("/solver")}
            className="sport-clip-chamfer inline-flex items-center gap-2 px-5 py-3 bg-[#FF5A00] hover:bg-[#FF7A1A] text-[#090A0D] font-bold text-xs uppercase tracking-wider cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            Go to Solver Workbench
          </button>
          <button
            type="button"
            onClick={() => onNavigate("/")}
            className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-[#14161B] hover:bg-[#1E2128] text-white border border-[#2E3442] text-xs font-semibold uppercase tracking-wider cursor-pointer"
          >
            Back to Landing
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Object.entries(PLANNED_ROUTES).map(([routeKey, item]) => (
          <button
            key={routeKey}
            type="button"
            onClick={() => onUnderDev(routeKey, item)}
            className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
              requestedPath === routeKey
                ? "bg-[#14161B] text-white border-[#FF5A00]"
                : "bg-white text-[#090A0D] border-slate-200 hover:border-[#FF5A00]"
            }`}
          >
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#FF5A00] sport-font-mono">
              {item.code} • {item.progress}%
            </div>
            <div className="sport-font-display text-base font-bold mt-1">{item.title}</div>
            <div
              className={`text-xs mt-1 ${
                requestedPath === routeKey ? "text-[#9BA2B2]" : "text-slate-500"
              }`}
            >
              {item.phase}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}