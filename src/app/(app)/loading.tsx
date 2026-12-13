export default function AppLoading() {
  return (
    <div className="mx-auto flex max-w-[1240px] flex-col gap-7 animate-pulse" aria-busy="true" aria-label="Loading workspace">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-4 w-36 rounded bg-panel-2" />
          <div className="h-8 w-60 rounded bg-panel-2" />
        </div>
        <div className="flex gap-2">
          <div className="hidden h-9 w-48 rounded-lg bg-panel-2 md:block" />
          <div className="h-9 w-9 rounded-lg bg-panel-2" />
          <div className="h-9 w-9 rounded-lg bg-panel-2" />
        </div>
      </div>
      <div className="flex flex-wrap gap-6">
        <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-6">
          <div className="h-72 rounded-2xl border border-line bg-panel" />
          <div className="h-80 rounded-2xl border border-line bg-panel" />
        </div>
        <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-6">
          <div className="h-72 rounded-2xl border border-line bg-panel" />
          <div className="h-52 rounded-2xl border border-line bg-panel" />
        </div>
      </div>
    </div>
  );
}
