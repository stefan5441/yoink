/**
 * The one header every page except home opens with: title, one line of secondary text, an optional action on the
 * right (docs/ui-guidelines.md, Page header).
 */
export function PageHeader({
  title,
  description,
  action,
}: {
  title: React.ReactNode;
  description: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl leading-tight font-semibold tracking-tight text-balance">{title}</h1>
        <p className="mt-1 max-w-2xl text-sm text-subtle-foreground">{description}</p>
      </div>
      {action}
    </header>
  );
}
