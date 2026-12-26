interface DonutChartProps {
  data: { name: string; value: number; color: string }[];
  title: string;
  totalLabel: string;
  totalValue: number;
  unit: '명' | '학급';
}

export function DonutChart({ data, title, totalLabel, totalValue, unit }: DonutChartProps) {
  // The chart is decorative. The label, denominator and every segment are visible text.
  const valid = Number.isSafeInteger(totalValue) && totalValue > 0 &&
    data.every(row => Number.isSafeInteger(row.value) && row.value >= 0) &&
    data.reduce((sum, row) => sum + row.value, 0) === totalValue;
  let count = 0;
  const sectors = valid ? data.filter(row => row.value > 0).map(row => {
    const from = 100 * count / totalValue;
    count += row.value;
    return row.color + ' ' + from + '% ' + (100 * count / totalValue) + '%';
  }) : [];

  return (
    <figure className="min-w-0">
      <figcaption className="mb-3 text-sm font-bold text-gray-900">{title}</figcaption>
      {valid ? <>
        <div className="flex flex-wrap items-center gap-4 rounded-2xl bg-stone-50 p-3">
          <span aria-hidden="true" className="grid size-[72px] shrink-0 place-content-center rounded-full"
            style={{ background: 'conic-gradient(' + sectors.join(',') + ')' }}>
            <span className="size-[46px] rounded-full bg-stone-50" />
          </span>
          <p className="min-w-0">
            <span className="block text-xs font-medium text-gray-600">{totalLabel}</span>
            <strong className="text-lg tabular-nums text-gray-900">{totalValue}{unit}</strong>
          </p>
        </div>
        <dl className="mt-2 divide-y divide-stone-100">
          {data.map(item => (
            <div key={item.name} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 text-sm">
              <dt className="flex items-center gap-2 text-gray-700">
                <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
                {item.name}
              </dt>
              <dd className="flex flex-wrap gap-x-3 font-semibold tabular-nums text-gray-900">
                <span>{item.value}{unit}</span>
                <span className="text-gray-600">{((item.value / totalValue) * 100).toFixed(1)}%</span>
              </dd>
            </div>
          ))}
        </dl>
      </> : <p className="text-sm text-gray-600">세부 수치와 합계를 확인해야 해요.</p>}
    </figure>
  );
}
