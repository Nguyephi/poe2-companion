import { Corners } from "./corners";

export function Panel({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`frame p-5 ${className}`}>
      <Corners />
      {children}
    </div>
  );
}
