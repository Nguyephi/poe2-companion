export function PageHeading({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-8">
      <h1 className="mb-2 text-3xl font-semibold text-gold">{title}</h1>
      <p className="max-w-prose text-muted">{children}</p>
    </div>
  );
}
