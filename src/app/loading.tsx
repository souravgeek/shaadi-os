export default function Loading() {
  return (
    <div role="status" className="loading-plan mx-auto max-w-6xl space-y-6 px-4 py-8">
      <span className="sr-only">Loading…</span>
      <div className="h-6 w-32 rounded bg-line" />
      <div className="h-10 w-2/3 rounded-lg bg-rule" />
      <div className="h-4 w-1/2 rounded bg-line" />
    </div>
  );
}
