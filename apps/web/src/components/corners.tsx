/** Our own corner ornament, drawn once and turned for each corner of a `.frame`. */
const CORNERS = [
  "top-0 left-0",
  "top-0 right-0 rotate-90",
  "right-0 bottom-0 rotate-180",
  "bottom-0 left-0 -rotate-90",
];

export function Corners() {
  return CORNERS.map((place) => (
    <svg key={place} aria-hidden="true" viewBox="0 0 22 22" className={`corner ${place}`}>
      <path d="M1 21V1h20" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M5 13V5h8" fill="none" stroke="currentColor" strokeWidth="1" opacity="0.6" />
      <path d="M5 2l3 3-3 3-3-3z" fill="currentColor" />
    </svg>
  ));
}
