interface RatioBarChartProps {
  data: { name: string; value: number; unit: string; color: string; description: string }[];
  title: string;
}

export function RatioBarChart({ data, title }: RatioBarChartProps) {
  const rows = data.filter(row => Number.isFinite(row.value) && row.value > 0);
  if (!rows.length) return null;
  const max = Math.max(...rows.map(row => row.value));
  return (
    <figure className="min-w-0 space-y-3">
      <figcaption className="text-sm font-bold text-gray-900">{title}</figcaption>
      <dl className="space-y-4">
        {rows.map(row => (
          <div key={row.name} className="space-y-1.5">
            <dt className="text-sm font-medium text-gray-700">{row.description}</dt>
            <dd className="flex flex-wrap items-center gap-x-3 gap-y-1 font-bold tabular-nums text-gray-900">
              {rows.length > 1 && <span aria-hidden="true" className="h-2 flex-[1_1_5em] rounded-full bg-stone-100">
                <span className="block h-full rounded-full" style={{ width: (100 * row.value / max) + '%', background: row.color }} />
              </span>}
              <span>{row.value}{row.unit}</span>
            </dd>
          </div>
        ))}
      </dl>
    </figure>
  );
}
