import React from "react";

export default function Styler() {
  return (
    <style>{`
      @import url('https://fonts.googleapis.com/css2?family=Chakra+Petch:ital,wght@0,600;0,700;1,700&family=JetBrains+Mono:wght@500;700&family=Space+Grotesk:wght@400;500;600;700&display=swap');

      .sport-font-display {
        font-family: 'Chakra Petch', 'Space Grotesk', sans-serif;
      }
      .sport-font-body {
        font-family: 'Space Grotesk', system-ui, sans-serif;
      }
      .sport-font-mono {
        font-family: 'JetBrains Mono', monospace;
      }
      @keyframes sportFadeSlide {
        0% {
          opacity: 0;
          transform: translateY(10px) scale(0.992);
        }
        100% {
          opacity: 1;
          transform: translateY(0) scale(1);
        }
      }
      .sport-view-enter {
        animation: sportFadeSlide 0.28s cubic-bezier(0.22, 1, 0.36, 1) both;
      }
      .sport-clip-chamfer {
        clip-path: polygon(10px 0, 100% 0, 100% calc(100% - 10px), calc(100% - 10px) 100%, 0 100%, 0 10px);
      }
    `}</style>
  );
}