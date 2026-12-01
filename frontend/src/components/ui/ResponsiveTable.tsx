import { useEffect, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

export interface ResponsiveTableColumn<T> {
  key: string;
  label: string;
  render: (row: T) => ReactNode;
  primary?: boolean;
  hideOnMobile?: boolean;
  headerClassName?: string;
  cellClassName?: string;
}

interface Props<T> {
  rows: T[];
  columns: ResponsiveTableColumn<T>[];
  getRowKey: (row: T) => string;
  emptyState?: ReactNode;
  actions?: (row: T) => ReactNode;
  mobileTitle?: (row: T) => ReactNode;
  mobileStatus?: (row: T) => ReactNode;
  scrollableDenseTable?: boolean;
}

export default function ResponsiveTable<T>({
  rows,
  columns,
  getRowKey,
  emptyState,
  actions,
  mobileTitle,
  mobileStatus,
  scrollableDenseTable = false,
}: Props<T>) {
  const [desktop, setDesktop] = useState(() => (
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(min-width: 768px)').matches
      : typeof window !== 'undefined' && window.innerWidth >= 768
  ));

  useEffect(() => {
    const query = window.matchMedia('(min-width: 768px)');
    const update = () => setDesktop(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  if (rows.length === 0) {
    return <>{emptyState}</>;
  }

  const primaryColumns = columns.filter((column) => column.primary);
  const visiblePrimaryColumns = primaryColumns.length > 0 ? primaryColumns : columns.slice(0, 2);
  const mobileDetails = columns.filter(
    (column) => !visiblePrimaryColumns.includes(column) && !column.hideOnMobile,
  );

  return (
    <>
      {!desktop && <div className="space-y-3" role="list" aria-label="Records">
        {rows.map((row) => (
          <article key={getRowKey(row)} role="listitem" className="card min-w-0 p-4">
            <div className="flex min-w-0 items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                {mobileTitle
                  ? mobileTitle(row)
                  : <div className="font-semibold text-gray-900">{visiblePrimaryColumns[0]?.render(row)}</div>}
              </div>
              {mobileStatus && <div className="shrink-0">{mobileStatus(row)}</div>}
            </div>

            {visiblePrimaryColumns.slice(1).map((column) => (
              <div key={column.key} className="mt-2 text-sm text-gray-600">
                <span className="mr-1 font-medium text-gray-500">{column.label}:</span>
                {column.render(row)}
              </div>
            ))}

            {mobileDetails.length > 0 && (
              <details className="mt-3 border-t border-gray-100 pt-2">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-sm font-medium text-[#0f2942]">
                  Details
                  <ChevronDown className="h-4 w-4 shrink-0" />
                </summary>
                <dl className="mt-2 grid grid-cols-1 gap-2 text-sm">
                  {mobileDetails.map((column) => (
                    <div key={column.key} className="grid grid-cols-[minmax(0,40%)_minmax(0,60%)] gap-2">
                      <dt className="font-medium text-gray-500">{column.label}</dt>
                      <dd className="min-w-0 text-gray-900">{column.render(row)}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            )}

            {actions && (
              <div className="mt-3 flex flex-wrap gap-2 border-t border-gray-100 pt-3">
                {actions(row)}
              </div>
            )}
          </article>
        ))}
      </div>}

      {desktop && <div className={scrollableDenseTable ? 'max-w-full overflow-x-auto' : ''}>
        {scrollableDenseTable && (
          <p className="mb-2 text-xs text-gray-500">Swipe table sideways to see all columns.</p>
        )}
        <div className="card max-w-full overflow-hidden">
          <table className="w-full min-w-full text-sm">
            <thead className="border-b border-gray-200 bg-gray-50">
              <tr>
                {columns.map((column) => (
                  <th
                    key={column.key}
                    scope="col"
                    className={`px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500 ${column.headerClassName ?? ''}`}
                  >
                    {column.label}
                  </th>
                ))}
                {actions && <th scope="col" className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-gray-500">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.map((row) => (
                <tr key={getRowKey(row)} className="hover:bg-gray-50">
                  {columns.map((column) => (
                    <td key={column.key} className={`px-4 py-3 align-middle ${column.cellClassName ?? ''}`}>
                      {column.render(row)}
                    </td>
                  ))}
                  {actions && <td className="px-4 py-3 text-right">{actions(row)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>}
    </>
  );
}
