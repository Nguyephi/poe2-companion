import Image from "next/image";

/*
 * Carved-stone ornaments in the spirit of the game's panels, all our own: the pictures are made by
 * `art/render-art.mjs`. They are decoration only: hidden from screen readers and never in the way of
 * the pointer.
 */
const FIGURES = { watcher: [520, 1021], angel: [960, 830] } as const;

/** A hooded stone figure with a gilded sun behind its head, its hands on a sword; or a winged one. */
export function Statue({
  figure = "watcher",
  className = "",
}: {
  figure?: keyof typeof FIGURES;
  className?: string;
}) {
  const [width, height] = FIGURES[figure];
  return (
    <Image
      alt=""
      src={`/art/${figure}.webp`}
      width={width}
      height={height}
      unoptimized
      className={`statue pointer-events-none max-w-none select-none ${className}`}
    />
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
      stroke="#8a6a30"
    >
      <path d="M0 8h138M182 8h138" />
      <path d="M20 11h112M188 11h112" strokeOpacity="0.4" />
      <path d="M160 1l7 7-7 7-7-7z" fill="#a5843f" />
      <path d="M144 8l6-5v10zM176 8l-6-5v10z" fill="#74726f" />
    </svg>
  );
}

/** A row of pointed stone arches, as along the foot of the game's panels. */
export function Arcade() {
  return <div aria-hidden className="arcade pointer-events-none h-20" />;
}

/** A title on a gilded plate, held up by a winged figure. */
export function Plaque({ children }: { children: React.ReactNode }) {
  return (
    <div className="plaque">
      <Statue figure="angel" className="mx-auto h-40 w-auto sm:h-52" />
      <span className="plaque-plate">{children}</span>
    </div>
  );
}
