import { Rule } from "./ornaments";

export function PageHeading({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-8">
      <h1 className="text-3xl font-semibold text-gold">{title}</h1>
      <Rule className="mt-1 mb-3" />
      <p className="max-w-prose text-muted">{children}</p>
    </div>
  );
}
