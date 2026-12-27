import { useId } from "react";

/*
 * Carved-stone ornaments in the spirit of the game's panels, all drawn by us. They are decoration
 * only: hidden from screen readers and never in the way of the pointer.
 */

/** A hooded stone figure with a sun behind its head, its hands on a sword. */
export function Watcher({ className = "" }: { className?: string }) {
  // Several stand on one page, and each needs its own names.
  const id = useId();
  return (
    <svg
      aria-hidden
      viewBox="0 0 200 330"
      className={`pointer-events-none ${className}`}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <defs>
        <linearGradient id={`${id}-stone`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8d8b86" />
          <stop offset="0.45" stopColor="#5b5a58" />
          <stop offset="1" stopColor="#232326" />
        </linearGradient>
        <radialGradient id={`${id}-sun`}>
          <stop offset="0" stopColor="#f3d27a" stopOpacity="0.85" />
          <stop offset="0.7" stopColor="#b98a34" stopOpacity="0.55" />
          <stop offset="1" stopColor="#6e4d18" stopOpacity="0.15" />
        </radialGradient>
        <linearGradient id={`${id}-fade`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.6" stopColor="#fff" />
          <stop offset="1" stopColor="#000" />
        </linearGradient>
        <mask id={`${id}-mask`}>
          <rect width="200" height="330" fill={`url(#${id}-fade)`} />
        </mask>
      </defs>
      <g mask={`url(#${id}-mask)`}>
        <circle cx="100" cy="70" r="46" fill={`url(#${id}-sun)`} />
        <circle cx="100" cy="70" r="52" fill="none" stroke="#cba75e" strokeOpacity="0.6" />
        {Array.from({ length: 16 }, (_, at) => (
          <path
            key={at}
            d={at % 2 ? "M100 14v-6" : "M97 16l3-14 3 14z"}
            transform={`rotate(${at * 22.5} 100 70)`}
            fill="#cba75e"
            fillOpacity="0.6"
            stroke="#cba75e"
            strokeOpacity="0.6"
          />
        ))}
        {/* The cloak, then the shoulders and the hood over it. */}
        <path
          d="M100 34c-20 4-29 22-29 44 0 12-3 18-14 24-20 10-30 26-32 52l-12 176h174l-12-176c-2-26-12-42-32-52-11-6-14-12-14-24 0-22-9-40-29-44z"
          fill={`url(#${id}-stone)`}
          stroke="#111"
        />
        <path
          d="M100 46c-14 4-19 18-19 34 0 14 8 24 19 30 11-6 19-16 19-30 0-16-5-30-19-34z"
          fill="#0c0c0e"
        />
        <path
          d="M91 82c0 10 4 18 9 22 5-4 9-12 9-22-5-4-13-4-18 0z"
          fill="#6f6d69"
          fillOpacity="0.55"
        />
        <g fill="none" stroke="#121214" strokeOpacity="0.75" strokeWidth="2.5">
          <path d="M71 104c10 12 19 16 29 17 10-1 19-5 29-17" />
          <path d="M48 128c-4 60-10 130-16 200M66 124c0 24-4 50-14 74M152 128c4 60 10 130 16 200M134 124c0 24 4 50 14 74" />
          <path d="M70 218c-4 36-8 74-10 110M130 218c4 36 8 74 10 110M84 226l-6 102M116 226l6 102" />
        </g>
        <g fill="none" stroke="#c9c5ba" strokeOpacity="0.35" strokeWidth="2">
          <path d="M75 62c3-11 9-18 18-22M42 126c-4 58-9 124-15 196M61 128c0 22-4 44-12 64" />
        </g>
        {/* Sleeves meeting over the sword. */}
        <path
          d="M46 142c4 34 22 56 48 62l12 0c26-6 44-28 48-62l12 40c-6 26-28 44-58 48h-16c-30-4-52-22-58-48z"
          fill={`url(#${id}-stone)`}
          stroke="#111"
        />
        <path d="M94 214h12l-2 116h-8z" fill="#9a978f" stroke="#111" />
        <path d="M76 206h48v9H76z" fill="#a9874a" stroke="#111" />
        <path d="M96 172h8v34h-8z" fill="#4b3a26" stroke="#111" />
        <circle cx="100" cy="168" r="7" fill="#cba75e" stroke="#111" />
        <path d="M86 184c6-5 22-5 28 0l-2 16c-8 4-16 4-24 0z" fill="#8d8b86" stroke="#111" />
      </g>
    </svg>
  );
}

/** A gold rule with a carved diamond, under a page's title. */
export function Rule({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 320 16"
      className={`pointer-events-none h-4 w-80 max-w-full ${className}`}
      fill="none"
      stroke="#a5843f"
    >
      <path d="M0 8h138M182 8h138" />
      <path d="M20 11h112M188 11h112" strokeOpacity="0.4" />
      <path d="M160 1l7 7-7 7-7-7z" fill="#cba75e" />
      <path d="M144 8l6-5v10zM176 8l-6-5v10z" fill="#74726f" />
    </svg>
  );
}

/** A row of pointed stone arches, as along the foot of the game's panels. */
export function Arcade() {
  return (
    <svg aria-hidden className="pointer-events-none block h-14 w-full">
      <defs>
        <linearGradient id="arcade-stone" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4a4a4d" />
          <stop offset="1" stopColor="#1a1a1d" />
        </linearGradient>
        <pattern id="arcade" width="56" height="56" patternUnits="userSpaceOnUse">
          <path d="M0 0h56v56H0z" fill="url(#arcade-stone)" />
          <path
            d="M6 56V32C6 20 16 12 28 4c12 8 22 16 22 28v24z"
            fill="#0b0b0d"
            stroke="#74726f"
            strokeOpacity="0.6"
          />
          <path
            d="M28 14v42M12 56V36c0-7 8-7 16 0 8-7 16-7 16 0v20"
            fill="none"
            stroke="#5b5a58"
            strokeWidth="2"
          />
          <circle cx="28" cy="22" r="5" fill="none" stroke="#5b5a58" strokeWidth="2" />
          <path d="M0 0h56" stroke="#a5843f" strokeWidth="2" />
          <path d="M0 4l4 5-4 5zM56 4l-4 5 4 5z" fill="#a5843f" fillOpacity="0.7" />
        </pattern>
      </defs>
      <rect width="100%" height="56" fill="url(#arcade)" opacity="0.75" />
    </svg>
  );
}

/** A title on a gilded plate, with a wing of carved stone to each side. */
export function Plaque({ children }: { children: React.ReactNode }) {
  return (
    <div className="plaque">
      <Wing />
      <span className="plaque-plate">{children}</span>
      <Wing turned />
    </div>
  );
}

function Wing({ turned = false }: { turned?: boolean }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 150 60"
      preserveAspectRatio="xMaxYMid meet"
      className={`h-12 min-w-0 flex-1 sm:h-14 ${turned ? "-scale-x-100" : ""}`}
    >
      {[0, 1, 2, 3, 4].map((at) => (
        <path
          key={at}
          d={`M150 ${44 - at * 3}C${120 - at * 6} ${46 - at * 7} ${84 - at * 2} ${44 - at * 8} ${30 + at * 16} ${50 - at * 11}c${10} ${-8 + at} ${40 - at * 4} ${-6} ${120 - at * 16} ${-10 + at * 5}z`}
          fill={["#2f2f32", "#434347", "#59585a", "#74726f", "#918e87"][at]}
          stroke="#0d0d0f"
        />
      ))}
      <path d="M8 50h142" stroke="#a5843f" strokeWidth="2" />
      <path d="M8 46l4 4-4 4-4-4z" fill="#cba75e" />
    </svg>
  );
}
