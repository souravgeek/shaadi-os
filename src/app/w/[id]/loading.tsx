export default function Loading() {
  return (
    <div role="status" className="loading-plan space-y-5">
      <span className="sr-only">Loading plan…</span>
      <div className="h-9 w-48 rounded-lg bg-line" />
      <div className="h-4 w-2/3 rounded bg-rule" />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="h-36 rounded-lg bg-rule" />
        <div className="h-36 rounded-lg bg-rule" />
      </div>
      <div className="h-4 w-1/2 rounded bg-line" />
      <div className="h-4 w-3/4 rounded bg-rule" />
    </div>
  );
}
