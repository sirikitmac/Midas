export default function AdminLoading() {
  return (
    <div className="mx-auto flex max-w-[1240px] flex-col gap-6 animate-pulse" aria-busy="true" aria-label="Loading admin overview">
      <div className="h-12 w-64 rounded bg-panel-2" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-32 rounded-2xl border border-line bg-panel" />
        ))}
      </div>
      <div className="h-96 rounded-2xl border border-line bg-panel" />
    </div>
  );
}
