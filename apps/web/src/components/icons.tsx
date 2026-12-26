/** Our own small line icons. Their buttons carry the names. */
function Icon({ d, fill = "none" }: { d: string; fill?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill={fill}
      stroke="currentColor"
      strokeWidth="2"
    >
      <path d={d} />
    </svg>
  );
}

export const Trash = () => <Icon d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />;
export const Cross = () => <Icon d="M6 6l12 12M18 6L6 18" />;
export const Pin = ({ filled }: { filled: boolean }) => (
  <Icon
    d="M12 3l2.7 5.8 6.3.8-4.6 4.4 1.2 6.3L12 17.2l-5.6 3.1 1.2-6.3L3 9.6l6.3-.8z"
    fill={filled ? "currentColor" : "none"}
  />
);
