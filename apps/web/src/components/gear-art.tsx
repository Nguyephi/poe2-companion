import type { GearKind } from "@/lib/gear-kind";

/*
 * Our own drawings for the gear slots, one for each kind of item: they show what sort of thing is
 * worn, not the item's own picture. The gem takes the item's rarity colour.
 */
const STEEL = "url(#gear-steel)";
const DARK = "url(#gear-dark)";
const HIDE = "url(#gear-hide)";
const GILT = "url(#gear-gilt)";
const line = { stroke: "#0b0b0d", strokeWidth: 1.5, strokeLinejoin: "round" } as const;
const etch = { fill: "none", stroke: "#0b0b0d", strokeOpacity: 0.55, strokeWidth: 1.5 } as const;
const shine = { fill: "none", stroke: "#fff6dd", strokeOpacity: 0.35, strokeWidth: 1.5 } as const;

/** The metals and leathers, once for all the drawings on the page. */
export function GearArtDefs() {
  const metals = [
    ["gear-steel", "#d9d8d2", "#85868a", "#3c3e44"],
    ["gear-dark", "#6d6f76", "#3a3c42", "#1b1c20"],
    ["gear-hide", "#8f6a48", "#5a3f2a", "#2c1e15"],
    ["gear-gilt", "#f0d694", "#b08c46", "#5e4620"],
  ] as const;
  return (
    <svg aria-hidden width="0" height="0" className="absolute">
      <defs>
        {metals.map(([id, light, mid, dark]) => (
          <linearGradient key={id} id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={light} />
            <stop offset="0.5" stopColor={mid} />
            <stop offset="1" stopColor={dark} />
          </linearGradient>
        ))}
        <radialGradient id="gear-red" cx="0.35" cy="0.3" r="0.9">
          <stop offset="0" stopColor="#ff8a7a" />
          <stop offset="0.45" stopColor="#c81f1f" />
          <stop offset="1" stopColor="#4c0808" />
        </radialGradient>
        <radialGradient id="gear-blue" cx="0.35" cy="0.3" r="0.9">
          <stop offset="0" stopColor="#9cc2ff" />
          <stop offset="0.45" stopColor="#2456c4" />
          <stop offset="1" stopColor="#0a1a4c" />
        </radialGradient>
      </defs>
    </svg>
  );
}

const Gem = ({ x, y, r }: { x: number; y: number; r: number }) => (
  <g>
    <path d={`M${x} ${y - r}l${r} ${r}l${-r} ${r}l${-r} ${-r}z`} fill="currentColor" {...line} />
    <path d={`M${x - r * 0.5} ${y - r * 0.1}l${r * 0.5} ${-r * 0.5}`} {...shine} />
  </g>
);

function flask(liquid: string) {
  return (
    <g>
      <path
        d="M40 34h20v14c14 6 20 18 20 34v66c0 16-10 24-30 24s-30-8-30-24V82c0-16 6-28 20-34z"
        fill={DARK}
        {...line}
      />
      <path d="M26 86c14 6 34-6 48 0v60c0 14-8 20-24 20s-24-6-24-20z" fill={liquid} />
      <path d="M32 78c2-10 6-16 14-20" {...shine} strokeWidth="4" />
      <path d="M30 96v46" {...shine} strokeWidth="4" />
      <path d="M36 26h28v12H36z" fill={GILT} {...line} />
      <path d="M42 12h16l3 14H39z" fill={HIDE} {...line} />
      <path d="M20 112h8M72 112h8M20 134h8M72 134h8" stroke="#b08c46" strokeWidth="4" />
    </g>
  );
}

/** Wide things are drawn on 100 by 100; weapons and flasks on 100 by 200. */
const ART: Record<GearKind, React.ReactNode> = {
  helmet: (
    <g>
      <path
        d="M50 8C26 8 14 26 14 50c0 16 3 30 8 40l16-6V58l12 8 12-8v26l16 6c5-10 8-24 8-40C86 26 74 8 50 8z"
        fill={STEEL}
        {...line}
      />
      <path d="M22 50h56l-4 8-24 8-24-8z" fill={DARK} {...line} />
      <path d="M50 4c-5 10-5 30 0 46 5-16 5-36 0-46z" fill={GILT} {...line} />
      <path d="M20 40c4-14 12-22 22-26" {...shine} />
      <path d="M26 66c1 8 2 12 4 16M74 66c-1 8-2 12-4 16" {...etch} />
      <Gem x={50} y={48} r={6} />
    </g>
  ),
  body: (
    <g>
      <path
        d="M34 10l-18 8L4 46l16 10 6-12v60l-6 32c18 10 42 10 60 0l-6-32V44l6 12 16-10-12-28-18-8c-6 10-26 10-32 0z"
        fill={HIDE}
        {...line}
      />
      <path d="M32 26c12 8 24 8 36 0l6 20-4 42c-14 8-26 8-40 0l-4-42z" fill={STEEL} {...line} />
      <path d="M50 32v60M30 50c14 6 26 6 40 0M30 68c14 6 26 6 40 0" {...etch} />
      <path d="M16 18L6 42l14 8 10-28zM84 18l10 24-14 8-10-28z" fill={STEEL} {...line} />
      <path d="M24 94c18 8 34 8 52 0v12c-18 8-34 8-52 0z" fill={DARK} {...line} />
      <path d="M36 110l-3 28M50 112v30M64 110l3 28" {...etch} />
      <path d="M34 34c-2 10-2 20 0 34" {...shine} />
      <Gem x={50} y={48} r={7} />
    </g>
  ),
  gloves: (
    <g>
      {["", "translate(100 0) scale(-1 1)"].map((turn) => (
        <g key={turn} transform={turn}>
          <path
            d="M8 88l4-34c-2-14-2-26 2-34l5 1 1 20 2-28h5l1 27 4-25 5 1-1 27 6-10 5 3-8 26-7 30z"
            fill={HIDE}
            {...line}
          />
          <path d="M10 58c8 5 18 6 28 3l-6 31c-8 3-18 2-26-2z" fill={STEEL} {...line} />
          <path d="M10 68c8 4 16 5 25 3M9 78c8 4 16 5 24 3" {...etch} />
        </g>
      ))}
      <Gem x={21} y={52} r={5} />
      <Gem x={79} y={52} r={5} />
    </g>
  ),
  boots: (
    <g>
      {[0, 34].map((x) => (
        <g key={x} transform={`translate(${x} ${x ? 4 : 0})`}>
          <path
            d="M14 10h24l-1 46c10 6 20 10 24 18l1 12H14c-4-20-2-50 0-76z"
            fill={HIDE}
            {...line}
          />
          <path d="M12 86h51v6H12z" fill={DARK} {...line} />
          <path d="M17 18c6 3 12 3 18 0l-2 34c-5 3-9 3-13 0z" fill={STEEL} {...line} />
          <path d="M38 62c6 6 14 8 20 14M16 62h20" {...etch} />
        </g>
      ))}
      <Gem x={26} y={34} r={5} />
      <Gem x={60} y={38} r={5} />
    </g>
  ),
  belt: (
    <g>
      <path d="M4 38c28 14 64 14 92 0v24c-28 14-64 14-92 0z" fill={HIDE} {...line} />
      <path d="M8 45c26 11 58 11 84 0M8 59c26 11 58 11 84 0" {...etch} strokeDasharray="4 3" />
      <path d="M14 42l10 4v24l-10-4zM86 42l-10 4v24l10-4z" fill={STEEL} {...line} />
      <path d="M32 36h36l5 6v26l-5 6H32l-5-6V42z" fill={GILT} {...line} />
      <path d="M38 43h24v24H38z" fill={DARK} {...line} />
      <Gem x={50} y={55} r={9} />
    </g>
  ),
  ring: (
    <g>
      <path
        d="M50 34a30 30 0 1 0 .1 0zM50 46a20 20 0 1 1-.1 0z"
        fill={GILT}
        fillRule="evenodd"
        {...line}
      />
      <path d="M30 34l8-10h24l8 10-10 12H40z" fill={STEEL} {...line} />
      <Gem x={50} y={26} r={16} />
      <path d="M26 58c-2 12 4 22 12 28" {...shine} />
    </g>
  ),
  amulet: (
    <g>
      <path
        d="M14 6c2 26 14 40 36 48 22-8 34-22 36-48"
        fill="none"
        stroke="#b08c46"
        strokeWidth="4"
        strokeDasharray="5 3"
      />
      <path d="M50 42l20 14-4 24-16 14-16-14-4-24z" fill={GILT} {...line} />
      <path d="M50 50l12 9-3 17-9 8-9-8-3-17z" fill={DARK} {...line} />
      <Gem x={50} y={67} r={10} />
    </g>
  ),
  charm: (
    <g>
      <path d="M50 6v14" stroke="#b08c46" strokeWidth="4" />
      <path
        d="M50 18c22 0 32 16 32 32 0 20-14 40-32 44-18-4-32-24-32-44 0-16 10-32 32-32z"
        fill={HIDE}
        {...line}
      />
      <path d="M28 44l14 6-12 6zM72 44l-14 6 12 6z" fill="#0b0b0d" />
      <path d="M36 70c8 6 20 6 28 0l-4 10H40z" fill="#0b0b0d" />
      <path d="M50 42v20M30 34c8-6 14-6 20-2 6-4 12-4 20 2" {...etch} strokeWidth="3" />
      <Gem x={50} y={32} r={6} />
    </g>
  ),
  "life-flask": flask("url(#gear-red)"),
  "mana-flask": flask("url(#gear-blue)"),
  blade: (
    <g transform="rotate(12 50 100)">
      <path d="M50 192l-15-34 3-86h24l3 86z" fill={STEEL} {...line} />
      <path d="M50 184V76" {...etch} />
      <path d="M42 80l-2 74" {...shine} />
      <path d="M22 64c18 6 38 6 56 0l4 10c-20 8-44 8-64 0z" fill={GILT} {...line} />
      <path d="M43 20h14l2 44H41z" fill={HIDE} {...line} />
      <path d="M42 30h16M42 40h16M42 50h17" {...etch} />
      <path d="M50 4l10 8-3 10H43l-3-10z" fill={GILT} {...line} />
      <Gem x={50} y={70} r={7} />
    </g>
  ),
  bow: (
    <g>
      <path
        d="M26 6C28 60 26 60 26 100s2 40 0 94"
        fill="none"
        stroke="#d9d8d2"
        strokeOpacity="0.7"
        strokeWidth="1.5"
      />
      <path
        d="M24 4c40 24 52 52 52 80v32c0 28-12 56-52 80l-2-8c30-24 40-46 40-72V84c0-26-10-48-40-72z"
        fill={HIDE}
        {...line}
      />
      <path d="M58 78h22v44H58z" fill={DARK} {...line} />
      <path d="M60 86h18M60 96h18M60 106h18M60 116h18" {...etch} />
      <path d="M24 4l16 14-8 6-10-12zM24 196l16-14-8-6-10 12z" fill={GILT} {...line} />
      <Gem x={69} y={70} r={7} />
      <Gem x={69} y={130} r={7} />
    </g>
  ),
  crossbow: (
    <g>
      <path d="M43 30h14l4 130-6 30H45l-6-30z" fill={HIDE} {...line} />
      <path
        d="M4 82c10-34 28-44 46-44s36 10 46 44l-8 2C80 62 66 54 50 54S20 62 12 84z"
        fill={STEEL}
        {...line}
      />
      <path
        d="M8 82l42 26 42-26"
        fill="none"
        stroke="#d9d8d2"
        strokeOpacity="0.7"
        strokeWidth="1.5"
      />
      <path d="M46 14h8v92h-8z" fill={STEEL} {...line} />
      <path d="M50 2l9 16H41z" fill={GILT} {...line} />
      <path d="M61 126l16 16-12 4z" fill={DARK} {...line} />
      <Gem x={50} y={126} r={8} />
    </g>
  ),
  quiver: (
    <g transform="rotate(10 50 100)">
      {[32, 44, 56, 68].map((x, at) => (
        <g key={x}>
          <path d={`M${x} ${70}V${22 + (at % 2) * 8}`} stroke="#8f6a48" strokeWidth="3" />
          <path
            d={`M${x} ${12 + (at % 2) * 8}l7 8v22l-7-6-7 6V${20 + (at % 2) * 8}z`}
            fill={STEEL}
            {...line}
          />
        </g>
      ))}
      <path d="M24 64h52l-8 124c-10 6-26 6-36 0z" fill={HIDE} {...line} />
      <path d="M22 60h56v14H22zM30 150h40l-1 12H31z" fill={GILT} {...line} />
      <path d="M36 82l4 62M64 82l-4 62" {...etch} />
      <Gem x={50} y={112} r={11} />
    </g>
  ),
  shield: (
    <g>
      <path
        d="M50 24c16 10 28 12 42 10 2 62-10 112-42 142C18 146 6 96 8 34c14 2 26 0 42-10z"
        fill={GILT}
        {...line}
      />
      <path
        d="M50 36c12 7 22 9 32 9 0 50-10 90-32 114C28 135 18 95 18 45c10 0 20-2 32-9z"
        fill={STEEL}
        {...line}
      />
      <path d="M50 38v118M20 84h60" {...etch} strokeWidth="3" />
      <path d="M26 54c0 22 2 42 8 60" {...shine} />
      <Gem x={50} y={84} r={14} />
    </g>
  ),
  focus: (
    <g>
      <path d="M50 192l-12-20 4-46h16l4 46z" fill={GILT} {...line} />
      <path
        d="M50 20c30 14 38 40 34 64-4 26-18 40-34 46-16-6-30-20-34-46-4-24 4-50 34-64z"
        fill={DARK}
        {...line}
      />
      <path
        d="M50 8l8 24-8 8-8-8zM8 76l22-4 4 10-8 8zM92 76l-22-4-4 10 8 8z"
        fill={GILT}
        {...line}
      />
      <path d="M50 44a34 34 0 1 0 .1 0z" fill={STEEL} {...line} />
      <Gem x={50} y={78} r={24} />
    </g>
  ),
  staff: (
    <g transform="rotate(8 50 100)">
      <path d="M46 40h8l2 154H44z" fill={HIDE} {...line} />
      <path d="M44 92h12v26H44zM43 176h14v18H43z" fill={GILT} {...line} />
      <path
        d="M50 6c22 6 30 24 22 42l-14 14H42L28 48C20 30 28 12 50 6zm0 14c-14 4-16 14-12 24l12 8 12-8c4-10 2-20-12-24z"
        fill={STEEL}
        fillRule="evenodd"
        {...line}
      />
      <Gem x={50} y={36} r={10} />
    </g>
  ),
  wand: (
    <g transform="rotate(16 50 100)">
      <path d="M46 60h8l5 118c-4 8-14 8-18 0z" fill={HIDE} {...line} />
      <path d="M42 132h16l1 12H41zM40 170h20v12H40z" fill={GILT} {...line} />
      <path d="M50 20l16 26-10 20H44L34 46z" fill={STEEL} {...line} />
      <path d="M47 74l1 52" {...shine} />
      <Gem x={50} y={44} r={11} />
    </g>
  ),
  mace: (
    <g transform="rotate(10 50 100)">
      <path d="M45 70h10l2 116H43z" fill={HIDE} {...line} />
      <path d="M42 128h16v8H42zM40 180h20v12H40z" fill={GILT} {...line} />
      <path
        d="M50 6l12 14 20 4-6 20 6 20-20 6-12 14-12-14-20-6 6-20-6-20 20-4z"
        fill={STEEL}
        {...line}
      />
      <path d="M50 18v54M24 44h52" {...etch} strokeWidth="3" />
      <Gem x={50} y={44} r={12} />
    </g>
  ),
  axe: (
    <g transform="rotate(10 50 100)">
      <path d="M45 10h10l2 178H43z" fill={HIDE} {...line} />
      <path d="M56 26c14 0 28-8 36-18 6 30 4 60-6 82-8-12-18-18-30-20z" fill={STEEL} {...line} />
      <path d="M44 34L22 28c-4 14-4 26 0 38l22-6z" fill={STEEL} {...line} />
      <path d="M86 22c3 20 2 38-4 54" {...shine} />
      <path d="M41 24h18v48H41zM41 176h18v14H41z" fill={GILT} {...line} />
      <Gem x={50} y={48} r={9} />
    </g>
  ),
  spear: (
    <g transform="rotate(10 50 100)">
      <path d="M46 66h8v130h-8z" fill={HIDE} {...line} />
      <path d="M50 2l16 44-10 26H44L34 46z" fill={STEEL} {...line} />
      <path d="M50 10v58" {...etch} />
      <path d="M30 64c14 6 26 6 40 0l-10 18H40z" fill={GILT} {...line} />
      <path d="M44 112h12v28H44z" fill={DARK} {...line} />
      <Gem x={50} y={72} r={7} />
    </g>
  ),
  other: (
    <g>
      <path d="M50 10l36 40-36 40-36-40z" fill={DARK} {...line} />
      <Gem x={50} y={50} r={20} />
    </g>
  ),
};

const TALL = new Set<GearKind>([
  "life-flask",
  "mana-flask",
  "blade",
  "bow",
  "crossbow",
  "quiver",
  "shield",
  "focus",
  "staff",
  "wand",
  "mace",
  "axe",
  "spear",
]);

/** An empty slot shows the same drawing as a faint shadow. */
export function GearArt({ kind, empty = false }: { kind: GearKind; empty?: boolean }) {
  const box = TALL.has(kind)
    ? "0 0 100 200"
    : kind === "body"
      ? "0 0 100 150"
      : kind === "belt"
        ? "0 24 100 58"
        : "0 0 100 100";
  return (
    <svg
      aria-hidden
      data-kind={kind}
      viewBox={box}
      className={`h-full w-full ${empty ? "opacity-25 grayscale" : "drop-shadow-[0_3px_4px_rgb(0_0_0/0.8)]"}`}
    >
      {ART[kind]}
    </svg>
  );
}
