export const STORAGE_CORRECTIONS_KEY = "gridpulse_corrections_log_v1";

export const FEATURE_MODULES = [
  {
    id: "solver",
    route: "/solver",
    name: "Solver Workbench",
    description:
      "Upload or snap a puzzle, edit any misread cell, log corrections, and step through deductions as they arrive.",
    ready: true,
  },
  {
    id: "daily-puzzles",
    route: "/daily-puzzles",
    name: "Daily Puzzles",
    description:
      "Fresh daily boards across easy, medium, and hard sets to warm up and test your solving streak.",
    ready: false,
  },
  {
    id: "personal-dashboard",
    route: "/personal-dashboard",
    name: "Personal Dashboard",
    description:
      "Track solved boards, step-by-step habits, accuracy notes, and saved puzzle sessions in one place.",
    ready: false,
  },
  {
    id: "variants",
    name: "Sudoku Variants",
    description:
      "Play and solve Killer, Samurai, Ice, Sandwich, and Windoku rule sets with variant-aware logic hints.",
    route: null,
    ready: false,
  },
  {
    id: "tournaments",
    name: "Tournaments",
    description:
      "Compete in scheduled multi-round brackets and timed leaderboard challenges across curated seed boards.",
    route: null,
    ready: false,
  },
  {
    id: "pvp",
    name: "PvP",
    description:
      "Race head-to-head against another player on identical grids with live progress and mistake penalties.",
    route: null,
    ready: false,
  },
];

export function normalizeRoutePath(raw) {
  if (!raw || typeof raw !== "string") return "/";
  const clean = raw.split("?")[0].split("#")[0].trim();
  if (!clean || clean === "") return "/";
  return clean.startsWith("/") ? clean : `/${clean}`;
}