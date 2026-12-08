export function BarTrendChart({ data = [], valueKey = 'requests', label = 'Requests', height = 160 }) {
  if (!data || data.length === 0) {
    return (
      <div
        style={{ height }}
        className="flex items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-400 dark:border-white/[0.08]"
      >
        No activity recorded in this window yet.
      </div>
    );
  }

  const maxVal = Math.max(1, ...data.map((d) => Number(d[valueKey] || 0)));

  return (
    <div className="space-y-2">
      <div
        style={{ height }}
        className="flex items-end gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 pt-4 pb-2 dark:border-white/[0.07] dark:bg-[#0D1017]"
      >
        {data.map((item) => {
          const val = Number(item[valueKey] || 0);
          const pct = Math.max(5, Math.round((val / maxVal) * 100));
          const errCount = Number(item.errors || 0);
          return (
            <div
              key={item.date}
              title={`${item.date}: ${val.toLocaleString()} ${label.toLowerCase()}${errCount > 0 ? ` (${errCount} errors)` : ''}`}
              className="group relative flex h-full flex-1 flex-col items-center justify-end"
            >
              <div
                style={{ height: `${pct}%` }}
                className="w-full max-w-[28px] rounded-t-md bg-blue-600/85 transition-all group-hover:bg-blue-500 dark:bg-blue-500/80 dark:group-hover:bg-blue-400"
              />
            </div>
          );
        })}
      </div>
      <div className="flex items-center justify-between font-mono text-[11px] tabular-nums text-slate-400">
        <span>{data[0]?.date}</span>
        <span>Peak: {maxVal.toLocaleString()} {label.toLowerCase()}</span>
        <span>{data[data.length - 1]?.date}</span>
      </div>
    </div>
  );
}
