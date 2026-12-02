import React, { useEffect, useRef, useState } from "react";
import { ArrowUpRight, ChevronDown, Lock, Play } from "lucide-react";
import { FEATURE_MODULES } from "../routes";

const INITIAL_BOARD = [
  [5, 0, 0, 4, 6, 7, 3, 0, 9],
  [9, 0, 3, 8, 1, 0, 4, 2, 7],
  [1, 7, 4, 2, 0, 3, 0, 0, 0],
  [2, 3, 1, 9, 7, 6, 8, 5, 4],
  [8, 5, 7, 1, 2, 4, 0, 9, 0],
  [4, 9, 6, 3, 0, 8, 1, 7, 2],
  [0, 0, 0, 0, 8, 9, 2, 6, 0],
  [7, 8, 2, 6, 4, 1, 0, 0, 5],
  [0, 1, 0, 0, 0, 0, 7, 0, 8],
];

const HERO_SOLVE_MOVES = [
  [5, 4, 5],
  [1, 5, 5],
  [2, 4, 9],
  [8, 2, 9],
  [7, 6, 9],
  [7, 7, 3],
  [6, 8, 1],
  [8, 7, 4],
  [6, 1, 4],
  [4, 8, 3],
  [4, 6, 6],
  [2, 8, 6],
  [2, 6, 5],
  [2, 7, 8],
  [0, 7, 1],
  [0, 1, 2],
  [0, 2, 8],
  [1, 1, 6],
  [6, 2, 5],
  [8, 3, 5],
  [6, 0, 3],
  [8, 0, 6],
  [6, 3, 7],
  [8, 5, 2],
  [8, 4, 3],
];

const KILLER_CAGES = [
  ["A", "A", "B", "C", "C", "D", "E", "E", "F"],
  ["A", "G", "B", "C", "H", "D", "E", "I", "F"],
  ["J", "G", "K", "L", "H", "M", "N", "I", "O"],
  ["J", "P", "K", "L", "Q", "M", "N", "R", "O"],
  ["S", "P", "T", "U", "Q", "V", "W", "R", "X"],
  ["S", "Y", "T", "U", "Z1", "V", "W", "Z2", "X"],
  ["Z3", "Y", "Z4", "Z5", "Z1", "Z6", "Z7", "Z2", "Z8"],
  ["Z3", "Z9", "Z4", "Z5", "Z10", "Z6", "Z7", "Z11", "Z8"],
  ["Z12", "Z9", "Z13", "Z14", "Z10", "Z15", "Z16", "Z11", "Z17"],
];

const KILLER_SUMS = {
  "0,0": "8",
  "0,2": "7",
  "0,3": "10",
  "0,5": "12",
  "0,6": "7",
  "0,8": "15",
  "1,1": "8",
  "1,4": "10",
  "1,7": "6",
  "2,0": "3",
  "2,2": "11",
  "2,3": "11",
  "2,5": "14",
  "2,6": "11",
  "2,8": "9",
  "4,0": "12",
  "4,2": "13",
  "4,3": "4",
  "4,4": "7",
  "4,5": "12",
  "4,6": "15",
  "4,7": "14",
  "4,8": "5",
};

const KILLER_GRID = [
  [5, 3, 0, 4, 6, 0, 3, 0, 9],
  [9, 0, 3, 8, 1, 5, 4, 2, 7],
  [1, 7, 4, 2, 9, 3, 0, 8, 6],
  [2, 3, 1, 9, 7, 6, 8, 5, 4],
  [8, 5, 7, 1, 2, 4, 6, 9, 3],
  [4, 9, 6, 3, 5, 8, 1, 7, 2],
  [3, 4, 5, 7, 8, 9, 2, 6, 1],
  [7, 8, 2, 6, 4, 1, 9, 3, 5],
  [6, 1, 9, 5, 3, 2, 7, 4, 8],
];

const SAMURAI_GRID = [
  [5, 3, 4, 0, 7, 0, 8, 1, 2],
  [6, 0, 0, 1, 9, 5, 0, 4, 3],
  [0, 9, 8, 0, 0, 0, 7, 6, 5],
  [8, 0, 0, 0, 6, 0, 0, 0, 3],
  [4, 0, 0, 8, 5, 3, 0, 0, 1],
  [7, 0, 0, 0, 2, 0, 0, 0, 6],
  [2, 6, 1, 0, 0, 0, 2, 8, 9],
  [3, 8, 2, 6, 4, 1, 4, 5, 7],
  [9, 1, 5, 0, 8, 0, 6, 7, 9],
];

const SAMURAI_OVERLAP_CELLS = new Set([
  "0,0", "0,1", "0,2", "1,0", "1,1", "1,2", "2,0", "2,1", "2,2",
  "0,6", "0,7", "0,8", "1,6", "1,7", "1,8", "2,6", "2,7", "2,8",
  "6,0", "6,1", "6,2", "7,0", "7,1", "7,2", "8,0", "8,1", "8,2",
  "6,6", "6,7", "6,8", "7,6", "7,7", "7,8", "8,6", "8,7", "8,8",
  "4,4",
]);

const ICE_FROZEN_CELLS = new Set([
  "0,1", "0,2", "1,1", "2,4", "3,4", "4,3", "4,4", "4,5", "5,4", "7,6", "7,7", "8,6",
]);

const SANDWICH_GRID = [
  [0, 9, 0, 0, 1, 0, 0, 0, 0],
  [0, 0, 1, 0, 0, 0, 9, 0, 0],
  [1, 0, 0, 0, 9, 0, 0, 0, 0],
  [0, 0, 0, 1, 0, 0, 0, 9, 0],
  [0, 1, 0, 0, 0, 9, 0, 0, 0],
  [0, 0, 9, 0, 0, 0, 1, 0, 0],
  [0, 0, 0, 9, 0, 0, 0, 1, 0],
  [9, 0, 0, 0, 0, 1, 0, 0, 0],
  [0, 0, 0, 0, 9, 0, 1, 0, 0],
];

const SANDWICH_ROW_CLUES = [13, 10, 0, 14, 11, 6, 8, 12, 5];
const SANDWICH_COL_CLUES = [15, 7, 11, 6, 14, 9, 4, 12, 0];

const WINDOKU_GRID = [
  [0, 2, 0, 0, 0, 0, 0, 7, 0],
  [4, 0, 0, 1, 0, 8, 0, 0, 3],
  [0, 0, 9, 0, 0, 0, 5, 0, 0],
  [0, 6, 0, 0, 4, 0, 0, 2, 0],
  [0, 0, 0, 7, 0, 2, 0, 0, 0],
  [0, 8, 0, 0, 9, 0, 0, 4, 0],
  [0, 0, 3, 0, 0, 0, 8, 0, 0],
  [7, 0, 0, 5, 0, 1, 0, 0, 9],
  [0, 4, 0, 0, 0, 0, 0, 6, 0],
];

const isWindokuWindowCell = (r, c) => {
  const inWindowR = (r >= 1 && r <= 3) || (r >= 5 && r <= 7);
  const inWindowC = (c >= 1 && c <= 3) || (c >= 5 && c <= 7);
  return inWindowR && inWindowC;
};

const VARIANTS = [
  {
    id: "normal",
    name: "Normal Sudoku",
    summary: "Classic 9×9 grid with row, column, and 3×3 box rules.",
    details: [
      "Fill every empty cell on the 9×9 board with a digit from 1 to 9.",
      "Each row, each column, and each 3×3 box contains digits 1–9 once with no repeats.",
      "Use cross-hatching and candidate elimination to find forced placements.",
    ],
  },
  {
    id: "killer",
    name: "Killer Sudoku",
    summary: "Dotted sum cages guide placements alongside standard Sudoku constraints.",
    details: [
      "Follow standard 9×9 row, column, and 3×3 box rules with no repeated digits.",
      "Dotted cages show target sums—digits inside a cage must add up to that total.",
      "Digits inside a cage never repeat, even across box or row borders.",
    ],
  },
  {
    id: "samurai",
    name: "Samurai Sudoku",
    summary: "Interlocking 9×9 boards sharing corner 3×3 overlap regions.",
    details: [
      "Combines overlapping 9×9 boards around a shared central and corner structure.",
      "Each 9×9 board obeys standard row, column, and 3×3 box constraints.",
      "Highlighted corner zones mark overlap regions that must satisfy interlocking rules.",
    ],
  },
  {
    id: "ice",
    name: "Ice Sudoku",
    summary: "Frozen cells stay locked until surrounding moves clear the frost.",
    details: [
      "Uses standard 9×9 rules while marking select cells with frost (❄).",
      "Frozen cells resist direct changes until nearby conditions thaw them.",
      "Solve open rows, columns, and boxes first to unlock frozen spots cleanly.",
    ],
  },
  {
    id: "sandwich",
    name: "Sandwich Sudoku",
    summary: "Edge clues give the sum of digits strictly between 1 and 9.",
    details: [
      "Follow standard 9×9 row, column, and 3×3 box rules with digits 1–9.",
      "Numbers outside a row or column show the sum of digits sandwiched between 1 and 9 in that line.",
      "If 1 and 9 sit next to each other with no cells between them, the sandwich sum is 0.",
    ],
  },
  {
    id: "windoku",
    name: "Windoku",
    summary: "Four shaded 3×3 window regions must also contain digits 1–9.",
    details: [
      "Follow standard 9×9 row, column, and 3×3 box placement rules.",
      "Each of the four shaded 3×3 'window' regions must also contain digits 1–9 with no repeats.",
      "Use window intersections with rows, columns, and standard boxes for extra deductions.",
    ],
  },
];

const cloneBoard = (b) => b.map((row) => [...row]);

function useSectionTransition(scrollerRef, options = { threshold: 0.45, immediate: false }) {
  const ref = useRef(null);
  const [active, setActive] = useState(Boolean(options.immediate));

  useEffect(() => {
    if (options.immediate) {
      setActive(true);
      return;
    }

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reducedMotion) {
      setActive(true);
      return;
    }

    const node = ref.current;
    const root = scrollerRef?.current ?? null;
    if (!node || typeof IntersectionObserver === "undefined") {
      setActive(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        setActive(entry.isIntersecting);
      },
      { root, threshold: options.threshold ?? 0.45 }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [scrollerRef, options.immediate, options.threshold]);

  return { ref, active };
}

function getKillerBorders(r, c) {
  const cage = KILLER_CAGES[r][c];
  return {
    topDiff: r === 0 || KILLER_CAGES[r - 1][c] !== cage,
    bottomDiff: r === 8 || KILLER_CAGES[r + 1][c] !== cage,
    leftDiff: c === 0 || KILLER_CAGES[r][c - 1] !== cage,
    rightDiff: c === 8 || KILLER_CAGES[r][c + 1] !== cage,
    shade: cage.charCodeAt(0) % 2 === 0 ? "bg-[#191D26]" : "bg-[#14171F]",
  };
}

function VariantBoard({ variantId }) {
  if (variantId === "sandwich") {
    return (
      <div className="w-full max-w-[364px] space-y-1.5 select-none">
        <div className="grid grid-cols-[1.5rem_1fr_1.5rem] gap-1 items-center">
          <div />
          <div className="grid grid-cols-9 text-[10px] font-bold sport-font-mono text-[#FF9E57] text-center">
            {SANDWICH_COL_CLUES.map((clue, c) => (
              <div key={c} className="flex items-center justify-center">
                {clue > 0 ? clue : ""}
              </div>
            ))}
          </div>
          <div />
        </div>

        <div className="grid grid-cols-[1.5rem_1fr_1.5rem] gap-1 items-stretch">
          <div className="grid grid-rows-9 text-[10px] font-bold sport-font-mono text-[#FF9E57] text-center">
            {SANDWICH_ROW_CLUES.map((clue, r) => (
              <div key={r} className="flex items-center justify-center h-full">
                {clue > 0 ? clue : ""}
              </div>
            ))}
          </div>

          <div className="aspect-square grid grid-cols-9 grid-rows-9 border-2 border-[#FF5A00]/75 rounded-xl overflow-hidden bg-[#14161B] shadow-xl">
            {SANDWICH_GRID.map((row, r) =>
              row.map((num, c) => {
                const isBound = num === 1 || num === 9;
                return (
                  <div
                    key={`${r}-${c}`}
                    className={`flex items-center justify-center text-xs sm:text-sm font-bold sport-font-mono ${
                      c % 3 === 2 && c !== 8
                        ? "border-r-2 border-r-[#FF7A1A]/55"
                        : "border-r border-r-white/10"
                    } ${
                      r % 3 === 2 && r !== 8
                        ? "border-b-2 border-b-[#FF7A1A]/55"
                        : "border-b border-b-white/10"
                    } ${
                      isBound
                        ? "bg-[#FF5A00]/20 text-[#FF9E57]"
                        : "bg-[#14161B] text-[#E2E6F0]"
                    }`}
                  >
                    {num !== 0 ? num : ""}
                  </div>
                );
              })
            )}
          </div>

          <div className="grid grid-rows-9 text-[10px] font-bold sport-font-mono text-[#FF9E57] text-center">
            {SANDWICH_ROW_CLUES.map((clue, r) => (
              <div key={r} className="flex items-center justify-center h-full">
                {clue > 0 ? clue : ""}
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-[1.5rem_1fr_1.5rem] gap-1 items-center">
          <div />
          <div className="grid grid-cols-9 text-[10px] font-bold sport-font-mono text-[#FF9E57] text-center">
            {SANDWICH_COL_CLUES.map((clue, c) => (
              <div key={c} className="flex items-center justify-center">
                {clue > 0 ? clue : ""}
              </div>
            ))}
          </div>
          <div />
        </div>
      </div>
    );
  }

  const grid =
    variantId === "killer"
      ? KILLER_GRID
      : variantId === "samurai"
      ? SAMURAI_GRID
      : variantId === "windoku"
      ? WINDOKU_GRID
      : INITIAL_BOARD;

  return (
    <div className="w-full max-w-[340px] aspect-square grid grid-cols-9 grid-rows-9 border-2 border-[#FF5A00]/75 rounded-xl overflow-hidden bg-[#14161B] shadow-xl">
      {grid.map((row, r) =>
        row.map((num, c) => {
          const key = `${r},${c}`;
          const isFrozen = variantId === "ice" && ICE_FROZEN_CELLS.has(key);
          const isOverlap = variantId === "samurai" && SAMURAI_OVERLAP_CELLS.has(key);
          const isWindow = variantId === "windoku" && isWindokuWindowCell(r, c);
          const isClue = INITIAL_BOARD[r][c] !== 0;
          const killer = variantId === "killer" ? getKillerBorders(r, c) : null;
          const cageLabel = variantId === "killer" ? KILLER_SUMS[key] : null;

          let cellTone = isClue ? "bg-[#1B1F27] text-white" : "bg-[#14161B] text-[#FF8C3B]";
          if (isFrozen) {
            cellTone = "bg-sky-500/25 text-sky-200";
          } else if (isOverlap) {
            cellTone = "bg-[#FF5A00]/22 text-[#FFB076]";
          } else if (isWindow) {
            cellTone = "bg-[#FF5A00]/18 text-[#FFD2B0]";
          } else if (killer) {
            cellTone = `${killer.shade} text-white`;
          }

          return (
            <div
              key={key}
              className={`relative flex items-center justify-center text-xs sm:text-sm font-bold sport-font-mono ${
                c % 3 === 2 && c !== 8
                  ? "border-r-2 border-r-[#FF7A1A]/55"
                  : "border-r border-r-white/10"
              } ${
                r % 3 === 2 && r !== 8
                  ? "border-b-2 border-b-[#FF7A1A]/55"
                  : "border-b border-b-white/10"
              } ${cellTone}`}
            >
              {killer && (
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-[2px] ${
                    killer.topDiff ? "border-t border-t-dashed border-[#FF9E57]/80" : ""
                  } ${
                    killer.bottomDiff ? "border-b border-b-dashed border-[#FF9E57]/80" : ""
                  } ${
                    killer.leftDiff ? "border-l border-l-dashed border-[#FF9E57]/80" : ""
                  } ${
                    killer.rightDiff ? "border-r border-r-dashed border-[#FF9E57]/80" : ""
                  }`}
                />
              )}
              {cageLabel && (
                <span className="absolute top-0.5 left-1 z-10 text-[8px] leading-none text-[#FF9E57] font-bold">
                  {cageLabel}
                </span>
              )}
              <span className="relative z-10">
                {isFrozen ? "❄" : num !== 0 ? num : ""}
              </span>
            </div>
          );
        })
      )}
    </div>
  );
}

export default function LandingView({ onNavigate }) {
  const [heroBoard, setHeroBoard] = useState(() => cloneBoard(INITIAL_BOARD));
  const [moveIdx, setMoveIdx] = useState(0);
  const [lastPlaced, setLastPlaced] = useState(null);
  const [notice, setNotice] = useState("");
  const [activeVariantId, setActiveVariantId] = useState("normal");

  const scrollerRef = useRef(null);
  const heroTransition = useSectionTransition(scrollerRef, { immediate: true });
  const howToPlayTransition = useSectionTransition(scrollerRef, { threshold: 0.45 });
  const featuresTransition = useSectionTransition(scrollerRef, { threshold: 0.45 });

  useEffect(() => {
    const timer = setInterval(() => {
      setMoveIdx((prevIdx) => {
        if (prevIdx >= HERO_SOLVE_MOVES.length) {
          setHeroBoard(cloneBoard(INITIAL_BOARD));
          setLastPlaced(null);
          return 0;
        }
        const [r, c, val] = HERO_SOLVE_MOVES[prevIdx];
        setHeroBoard((prevBoard) => {
          const next = cloneBoard(prevBoard);
          next[r][c] = val;
          return next;
        });
        setLastPlaced([r, c]);
        return prevIdx + 1;
      });
    }, 650);

    return () => clearInterval(timer);
  }, []);

  const handleJumpToSection = (e, id) => {
    e.preventDefault();
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: "auto", block: "start" });
    }
  };

  const handleFeatureClick = (mod) => {
    if (mod.ready) {
      onNavigate(mod.route);
      return;
    }
    setNotice(`${mod.name} is under development and will open in a future update.`);
  };

  const activeVariant = VARIANTS.find((v) => v.id === activeVariantId) || VARIANTS[0];
  const sideVariants = VARIANTS.filter((v) => v.id !== activeVariant.id);

  return (
    <div
      ref={scrollerRef}
      className="sport-view-enter w-full h-dvh overflow-y-auto snap-y snap-mandatory flex flex-col"
    >
      {/* Hero */}
      <section
        ref={heroTransition.ref}
        className={`relative snap-start snap-always shrink-0 w-full h-dvh flex items-center bg-[#090A0D] text-white border-b border-[#2A2E39] overflow-hidden px-6 sm:px-10 lg:px-14 py-10 transition-[transform] duration-100 ease-out ${
          heroTransition.active
            ? "opacity-100 translate-y-0 scale-100 blur-0"
            : "opacity-35 -translate-y-6 scale-[0.985] blur-[1px]"
        }`}
      >
        <div
          aria-hidden="true"
          style={{
            transform: "translate(14%, -6%) rotate(-14deg) scale(1.25)",
          }}
          className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.5]"
        >
          <div className="w-[540px] max-w-[90vw] aspect-square grid grid-cols-9 grid-rows-9 border-2 border-[#FF7A1A]/70 shadow-[0_0_48px_rgba(255,90,0,0.28)]">
            {Array.from({ length: 81 }).map((_, idx) => {
              const r = Math.floor(idx / 9);
              const c = idx % 9;
              return (
                <div
                  key={idx}
                  className={`${
                    c % 3 === 2 && c !== 8
                      ? "border-r-2 border-r-[#FF7A1A]/60"
                      : "border-r border-r-[#FF7A1A]/25"
                  } ${
                    r % 3 === 2 && r !== 8
                      ? "border-b-2 border-b-[#FF7A1A]/60"
                      : "border-b border-b-[#FF7A1A]/25"
                  }`}
                />
              );
            })}
          </div>
        </div>

        <div className="relative z-10 w-full grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-5">
            <h1 className="sport-font-display text-4xl sm:text-5xl lg:text-6xl font-bold uppercase tracking-tight leading-[1.03]">
              Grid <span className="text-[#FF5A00]">Pulse.</span>
            </h1>

            <p className="text-sm sm:text-base text-[#C4C9D4] max-w-xl leading-relaxed">
              Every Clue. One Full Board.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href="#how-to-play"
                onClick={(e) => handleJumpToSection(e, "how-to-play")}
                className="sport-clip-chamfer inline-flex items-center gap-2 px-6 py-3.5 bg-[#FF5A00] hover:bg-[#FF7A1A] text-[#090A0D] font-bold text-sm uppercase tracking-wider transition-colors"
              >
                <Play className="w-4 h-4 fill-current" />
                How to Play
              </a>
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col items-center justify-center">
            <div className="w-full max-w-[350px] aspect-square rounded-2xl bg-[#14161B] p-3 shadow-2xl border border-[#2C313E]">
              <div className="w-full h-full grid grid-cols-9 grid-rows-9 border-2 border-[#090A0D] rounded overflow-hidden bg-white">
                {heroBoard.map((row, r) =>
                  row.map((num, c) => {
                    const isClue = INITIAL_BOARD[r][c] !== 0;
                    const isJustPlaced =
                      lastPlaced && lastPlaced[0] === r && lastPlaced[1] === c && num !== 0;

                    return (
                      <div
                        key={`${r}-${c}`}
                        className={`flex items-center justify-center text-xs sm:text-sm font-bold sport-font-mono transition-colors duration-200 ${
                          c % 3 === 2 && c !== 8
                            ? "border-r-2 border-r-[#090A0D]"
                            : "border-r border-r-slate-200"
                        } ${
                          r % 3 === 2 && r !== 8
                            ? "border-b-2 border-b-[#090A0D]"
                            : "border-b border-b-slate-200"
                        } ${
                          isJustPlaced
                            ? "bg-[#FF5A00] text-white"
                            : isClue
                            ? "bg-slate-50 text-[#090A0D]"
                            : "bg-white text-[#FF5A00]"
                        }`}
                      >
                        {num !== 0 ? num : ""}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
            <p className="text-[11px] text-[#8F96A6] mt-4 sport-font-mono uppercase tracking-wider">
              Live board loop • Move {moveIdx} / {HERO_SOLVE_MOVES.length}
            </p>
          </div>
        </div>
      </section>

      {/* How to Play */}
      <section
        ref={howToPlayTransition.ref}
        id="how-to-play"
        className={`snap-start snap-always shrink-0 w-full h-dvh flex flex-col justify-center px-6 sm:px-10 lg:px-14 py-10 bg-[#111318] text-white border-b border-[#262A34] overflow-hidden transition-[opacity,transform,filter] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          howToPlayTransition.active
            ? "opacity-100 translate-y-0 scale-100 blur-0"
            : "opacity-35 translate-y-8 scale-[0.985] blur-[1px]"
        }`}
      >
        <div className="w-full space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#FF5A00] sport-font-mono">
                Rules & Variants
              </p>
              <h2 className="sport-font-display text-2xl sm:text-3xl font-bold uppercase tracking-tight mt-1">
                How to Play
              </h2>
            </div>
            <span className="text-xs text-[#9BA2B2] sport-font-mono">
              Click a variant on the right to switch into focus
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-4 flex items-center justify-center">
              <VariantBoard variantId={activeVariant.id} />
            </div>

            <div className="lg:col-span-5 rounded-2xl bg-[#171A21] border border-[#FF5A00] p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#FF5A00] sport-font-mono">
                  Active Variant
                </span>
                <ChevronDown className="w-4 h-4 text-[#FF7A1A] rotate-180" />
              </div>

              <h3 className="sport-font-display text-2xl font-bold uppercase text-white">
                {activeVariant.name}
              </h3>

              <p className="text-sm text-[#C4C9D4]">{activeVariant.summary}</p>

              <ul className="space-y-2.5 text-xs sm:text-sm text-[#E2E6F0] leading-relaxed pt-1">
                {activeVariant.details.map((line, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="text-[#FF5A00] font-bold sport-font-mono">•</span>
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="lg:col-span-3 flex flex-col gap-2.5 max-h-[360px] overflow-y-auto pr-1">
              {sideVariants.map((variant) => (
                <button
                  key={variant.id}
                  type="button"
                  onClick={() => setActiveVariantId(variant.id)}
                  className="w-full px-4 py-3.5 rounded-xl bg-[#14161B] hover:bg-[#1A1E26] border border-[#262A34] hover:border-[#FF5A00] text-left flex items-center justify-between gap-2 transition-colors cursor-pointer shrink-0"
                >
                  <span className="sport-font-display text-sm font-bold uppercase tracking-wide text-[#D5DAE5] truncate">
                    {variant.name}
                  </span>
                  <ArrowUpRight className="w-4 h-4 text-[#FF7A1A] shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Feature Boxes */}
      <section
        ref={featuresTransition.ref}
        id="features"
        className={`snap-start snap-always shrink-0 w-full h-[max-content] flex flex-col justify-center px-6 sm:px-10 lg:px-14 py-10 bg-[#F4F6F9] overflow-y-auto transition-[opacity,transform,filter] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          featuresTransition.active
            ? "opacity-100 translate-y-0 scale-100 blur-0"
            : "opacity-35 translate-y-8 scale-[0.985] blur-[1px]"
        }`}
      >
        <div className="w-full space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="sport-font-display text-2xl sm:text-3xl font-bold uppercase tracking-tight text-[#090A0D]">
              Features
            </h2>
            {notice && (
              <div className="px-3.5 py-1.5 rounded-lg bg-slate-200 text-slate-700 text-xs font-medium">
                {notice}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {FEATURE_MODULES.map((mod) => (
              <button
                key={mod.id}
                type="button"
                onClick={() => handleFeatureClick(mod)}
                className={`group text-left rounded-2xl p-6 border transition-all duration-150 flex flex-col justify-between gap-4 cursor-pointer ${
                  mod.ready
                    ? "bg-white border-slate-200 hover:border-[#FF5A00] shadow-sm hover:shadow-md text-[#090A0D]"
                    : "bg-slate-200/80 border-slate-300 opacity-55 hover:opacity-70 text-slate-600 shadow-none"
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[11px] font-bold uppercase tracking-wider sport-font-mono ${
                        mod.ready ? "text-[#FF5A00]" : "text-slate-500"
                      }`}
                    >
                      {mod.ready ? "Ready" : "Under Development"}
                    </span>
                    {mod.ready ? (
                      <ArrowUpRight className="w-4 h-4 text-[#090A0D] group-hover:text-[#FF5A00] transition-colors" />
                    ) : (
                      <Lock className="w-4 h-4 text-slate-500" />
                    )}
                  </div>

                  <h3
                    className={`sport-font-display text-xl font-bold uppercase ${
                      mod.ready ? "text-[#090A0D]" : "text-slate-700"
                    }`}
                  >
                    {mod.name}
                  </h3>

                  <p className="text-sm leading-relaxed text-slate-600">{mod.description}</p>
                </div>

                <div className="text-xs font-bold uppercase tracking-wider sport-font-mono pt-1">
                  {mod.ready ? (
                    <span className="text-[#090A0D] group-hover:text-[#FF5A00] transition-colors">
                      Open →
                    </span>
                  ) : (
                    <span className="text-slate-500">Coming Soon</span>
                  )}
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}