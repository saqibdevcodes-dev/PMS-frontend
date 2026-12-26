import { Money } from './Money';
import { t, useLocale } from '../lib/i18n';
import { useMemo, useState, type ReactNode } from 'react';
import {
  useReactTable,
  getCoreRowModel,
  flexRender,
  type ColumnDef,
  type VisibilityState,
  type RowSelectionState,
} from '@tanstack/react-table';
import { Building2, Columns3, ChevronLeft, ChevronRight, ArrowUpRight, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { bookingIdentity, date, humanize, labelOf, moneyFields } from '../lib/format';
import { type Row, asRows, row } from '../lib/types';
import { RecordImage } from './ImageUpload';
import { Select } from './Select';
import { Badge, Button, EmptyState, Skeleton } from './ui';
import { usePreferences } from '../stores/preferences';
import { VerificationSummary } from './OwnershipVerification';
export function DisplayValue({
  name,
  value,
  currency = usePreferences.getState().currency,
}: {
  name: string;
  value: unknown;
  currency?: string;
}) {
  useLocale();
  if (value === null || value === undefined || value === '')
    return <span className="muted">—</span>;
  if (name === 'verification') return <VerificationSummary value={value} />;
  if (name === 'photoId' || name === 'proofImageId' || name === 'imageId' || name === 'logoId')
    return <RecordImage id={String(value)} />;
  if (name === 'photoIds' && Array.isArray(value))
    return (
      <div className="record-gallery">
        {value.map((id) => (
          <RecordImage key={String(id)} id={String(id)} />
        ))}
      </div>
    );
  if (name === 'status' || typeof value === 'boolean') return <Badge value={value} />;
  if (moneyFields.test(name))
    return (
      <span className="numeric">
        <Money value={value} currency={currency} />
      </span>
    );
  if (/At$|Date$/.test(name)) return <span className="nowrap">{date(value)}</span>;
  if (name === 'identityLast4') return <span className="numeric">•••• {String(value)}</span>;
  if (
    name === 'id' ||
    /Id$/.test(name) ||
    (typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(value))
  )
    return <span>&mdash;</span>;
  if (name === 'category' && value === 'SELLER') return <span>{humanize(value)}</span>;
  if (name === 'roles')
    return (
      <span>
        {asRows(value)
          .map((v) => String(row(v.role).name ?? v.name ?? ''))
          .filter(Boolean)
          .join(', ') || t('No roles')}
      </span>
    );
  if (Array.isArray(value))
    return (
      <span className="muted">
        {value.length} {humanize(name).toLowerCase()}
      </span>
    );
  if (typeof value === 'object') return <span>{labelOf(row(value))}</span>;
  if (name === 'action' && typeof value === 'string' && /^[a-z_]+\.[a-z_.]+$/.test(value))
    return <span>{humanize(value)}</span>;
  if (name === 'kind' && value === 'CONTRIBUTION') return <span>{humanize(value)}</span>;
  if (
    name === 'paymentType' ||
    name === 'type' ||
    name === 'operation' ||
    name === 'method' ||
    name === 'treatment' ||
    name === 'source'
  )
    return <span>{humanize(String(value))}</span>;
  return <span>{String(value)}</span>;
}
export function DataTable({
  data,
  columns,
  busy,
  onRow,
  actions,
  page = 1,
  total,
  limit = 25,
  onPage,
  currency = usePreferences.getState().currency,
  empty,
  controls = true,
  directory = false,
  imageIdentity,
  onLimit,
  renderCell,
  columnLabels,
}: {
  data: Row[];
  columns: string[];
  busy?: boolean;
  onRow?: (record: Row) => void;
  actions?: (record: Row) => ReactNode;
  page?: number;
  total?: number;
  limit?: number;
  onPage?: (page: number) => void;
  currency?: string;
  empty?: ReactNode;
  controls?: boolean;
  directory?: boolean;
  imageIdentity?: 'name' | 'number';
  onLimit?: (limit: number) => void;
  renderCell?: (column: string, record: Row) => ReactNode | undefined;
  columnLabels?: Record<string, string>;
}) {
  const language = useLocale();
  const [visibility, setVisibility] = useState<VisibilityState>({});
  const [selection, setSelection] = useState<RowSelectionState>({});
  const definitions = useMemo<ColumnDef<Row>[]>(
    () => [
      ...(controls
        ? [
            {
              id: 'select',
              header: ({ table }) => (
                <input
                  type="checkbox"
                  aria-label={t('Select this page')}
                  checked={table.getIsAllRowsSelected()}
                  onChange={table.getToggleAllRowsSelectedHandler()}
                />
              ),
              cell: ({ row: r }) => (
                <input
                  type="checkbox"
                  aria-label={t('Select {0}', { '0': labelOf(r.original) })}
                  checked={r.getIsSelected()}
                  onChange={r.getToggleSelectedHandler()}
                  onClick={(e) => e.stopPropagation()}
                />
              ),
              enableHiding: false,
            } satisfies ColumnDef<Row>,
          ]
        : []),
      ...columns
        .filter(
          (k) =>
            k !== 'updatedAt' &&
            k !== 'id' &&
            (!/Ids?$/.test(k) || /^(photoId|photoIds|proofImageId|imageId)$/.test(k)),
        )
        .map(
          (key, index) =>
            ({
              accessorKey: key,
              header: columnLabels?.[key]
                ? t(columnLabels[key])
                : directory && key === 'name'
                  ? t('Full name')
                  : directory && key === 'createdAt'
                    ? t('Creation Time')
                    : humanize(key),
              cell: ({ row: r, getValue }) =>
                renderCell?.(key, r.original) ??
                ((key === 'reference' || key === 'bookingReference') &&
                bookingIdentity(r.original)?.reference === getValue() &&
                bookingIdentity(r.original) &&
                bookingIdentity(r.original)?.title !== getValue() ? (
                  <div className="booking-identity-cell">
                    {onRow && index === 0 ? (
                      <button className="record-link" onClick={() => onRow(r.original)}>
                        {bookingIdentity(r.original)?.title}
                        <ArrowUpRight size={13} />
                      </button>
                    ) : (
                      <strong>{bookingIdentity(r.original)?.title}</strong>
                    )}
                    <small>{String(getValue())}</small>
                  </div>
                ) : imageIdentity === key ? (
                  <div className="resource-identity">
                    <span className="resource-thumbnail" aria-hidden="true">
                      <RecordImage
                        id={String(
                          (Array.isArray(r.original.photoIds)
                            ? r.original.photoIds[0]
                            : undefined) ||
                            r.original.photoId ||
                            '',
                        )}
                        alt={labelOf(r.original)}
                        fallback={<Building2 size={20} />}
                      />
                      {Array.isArray(r.original.photoIds) && r.original.photoIds.length > 1 && (
                        <span className="photo-count">{r.original.photoIds.length}</span>
                      )}
                    </span>
                    <div className="resource-identity-text">
                      <button className="record-link" onClick={() => onRow?.(r.original)}>
                        <span>{String(getValue())}</span>
                        <ArrowUpRight size={13} />
                      </button>
                      <small>
                        {imageIdentity === 'name'
                          ? String(r.original.code ?? '')
                          : humanize(String(r.original.type ?? ''))}
                      </small>
                    </div>
                  </div>
                ) : directory && key === 'name' ? (
                  <div className="customer-identity">
                    {onRow ? (
                      <button
                        type="button"
                        className="customer-avatar customer-avatar-btn"
                        onClick={() => onRow(r.original)}
                        aria-label={labelOf(r.original)}
                      >
                        <RecordImage
                          id={r.original.photoId ? String(r.original.photoId) : undefined}
                          alt={labelOf(r.original)}
                          fallback={labelOf(r.original)
                            .split(/\s+/)
                            .slice(0, 2)
                            .map((part) => part[0])
                            .join('')
                            .toUpperCase()}
                        />
                      </button>
                    ) : (
                      <span className="customer-avatar" aria-hidden="true">
                        <RecordImage
                          id={r.original.photoId ? String(r.original.photoId) : undefined}
                          alt={labelOf(r.original)}
                          fallback={labelOf(r.original)
                            .split(/\s+/)
                            .slice(0, 2)
                            .map((part) => part[0])
                            .join('')
                            .toUpperCase()}
                        />
                      </span>
                    )}
                    <div>
                      <button className="record-link" onClick={() => onRow?.(r.original)}>
                        <span className="customer-name-text">{String(getValue())}</span>
                        {r.original.fatherName ? (
                          <span className="customer-father-name">
                            {' '}
                            <span className="customer-relation-tag">
                              {/^(s\/o|d\/o|w\/o|so|do|wo)\b/i.test(
                                String(r.original.fatherName).trim(),
                              )
                                ? ''
                                : 'S/O '}
                            </span>
                            {String(r.original.fatherName)}
                          </span>
                        ) : null}
                      </button>
                      <small>
                        <span>{String(r.original.reference ?? '')}</span>
                        {r.original.fatherName ? (
                          <span className="customer-father-sub">
                            {' '}
                            · {t('Guardian')}: {String(r.original.fatherName)}
                          </span>
                        ) : null}
                      </small>
                    </div>
                  </div>
                ) : index === 0 && onRow ? (
                  <button className="record-link" onClick={() => onRow(r.original)}>
                    <DisplayValue name={key} value={getValue()} currency={currency} />
                    <ArrowUpRight size={13} />
                  </button>
                ) : (
                  <DisplayValue name={key} value={getValue()} currency={currency} />
                )),
            }) satisfies ColumnDef<Row>,
        ),
      ...(actions
        ? [
            {
              id: 'actions',
              header: columnLabels?.actions
                ? t(columnLabels.actions)
                : directory
                  ? t('Actions')
                  : '',
              cell: ({ row: r }) => actions(r.original),
              enableHiding: false,
            } satisfies ColumnDef<Row>,
          ]
        : []),
    ],
    // humanize reads the active locale, so headers must be rebuilt when it changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      columns,
      controls,
      onRow,
      actions,
      currency,
      language,
      directory,
      imageIdentity,
      renderCell,
      columnLabels,
    ],
  );
  const table = useReactTable({
    data,
    columns: definitions,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (r, index) => r.id ?? String(index),
    state: { columnVisibility: visibility, rowSelection: selection },
    onColumnVisibilityChange: setVisibility,
    onRowSelectionChange: setSelection,
    enableRowSelection: true,
  });
  const totalRows = total ?? data.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / limit));
  return (
    <div
      className={
        'table-container' +
        (directory ? ' customer-directory' : '') +
        (imageIdentity ? ' resource-directory' : '')
      }
    >
      {controls && (
        <div className="table-options">
          <span>
            {totalRows.toLocaleString()} {t('records')}
            {Object.values(selection).filter(Boolean).length > 0 && (
              <Button
                variant="ghost"
                size="small"
                onClick={async () => {
                  await navigator.clipboard.writeText(
                    table
                      .getSelectedRowModel()
                      .rows.map((r) => String(r.original.reference ?? labelOf(r.original)))
                      .join('\n'),
                  );
                  toast.success(t('Selected references copied'));
                }}
              >
                <Copy size={13} />
                {t('Copy selected references')}
              </Button>
            )}
          </span>
          <details className="column-picker">
            <summary>
              <Columns3 size={14} />
              {t('Columns')}
            </summary>
            <div>
              {table
                .getAllLeafColumns()
                .filter((c) => c.getCanHide())
                .map((column) => (
                  <label key={column.id}>
                    <input
                      type="checkbox"
                      checked={column.getIsVisible()}
                      onChange={column.getToggleVisibilityHandler()}
                    />
                    {columnLabels?.[column.id] ? t(columnLabels[column.id]) : humanize(column.id)}
                  </label>
                ))}
            </div>
          </details>
        </div>
      )}
      {busy ? (
        <Skeleton rows={6} />
      ) : !data.length ? (
        (empty ?? (
          <EmptyState
            title={t('No records yet')}
            description={t(
              'New records will appear here. Try adjusting your filters or create your first record.',
            )}
          />
        ))
      ) : (
        <div className="table-scroll">
          <table>
            <thead>
              {table.getHeaderGroups().map((group) => (
                <tr key={group.id}>
                  {group.headers.map((header) => (
                    <th key={header.id} scope="col" data-column={header.column.id}>
                      {header.isPlaceholder
                        ? null
                        : flexRender(header.column.columnDef.header, header.getContext())}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody>
              {table.getRowModel().rows.map((r) => (
                <tr
                  key={r.id}
                  data-selected={r.getIsSelected()}
                  className={onRow ? 'interactive-row' : undefined}
                  onClick={(e) => {
                    const el = e.target as HTMLElement | null;
                    if (
                      el?.closest(
                        'button, a, input, select, textarea, [role="menuitem"], .actions-menu-trigger',
                      )
                    )
                      return;
                    onRow?.(r.original);
                  }}
                >
                  {r.getVisibleCells().map((cell) => (
                    <td key={cell.id} data-column={cell.column.id}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {onPage && totalRows > 0 && (
        <div className="pagination">
          <div className="pagination-summary">
            {onLimit && (
              <label className="page-size">
                {t('Rows per page')}
                <Select
                  aria-label={t('Rows per page')}
                  value={limit}
                  disabled={busy}
                  onChange={(value) => {
                    setSelection({});
                    onLimit(Number(value));
                  }}
                  options={[10, 25, 50, 100].map((size) => ({
                    value: String(size),
                    label: String(size),
                  }))}
                />
              </label>
            )}
            <span>
              {t('Showing')} {page.toLocaleString()} {t('of')} {totalPages.toLocaleString()}
            </span>
          </div>
          <div>
            <Button
              variant="secondary"
              size="small"
              disabled={page <= 1 || busy}
              onClick={() => {
                setSelection({});
                onPage(page - 1);
              }}
            >
              <ChevronLeft size={15} />
              {t('Previous')}
            </Button>
            {directory ? (
              [...new Set([1, page - 1, page, page + 1, totalPages])]
                .filter((n) => n >= 1 && n <= totalPages)
                .sort((a, b) => a - b)
                .map((n, i, pages) => (
                  <span className="page-number-group" key={n}>
                    {i > 0 && n - pages[i - 1]! > 1 && <span aria-hidden="true">…</span>}
                    <Button
                      variant={n === page ? 'primary' : 'ghost'}
                      size="small"
                      aria-current={n === page ? 'page' : undefined}
                      aria-label={t('Page {page}', { page: n })}
                      disabled={busy}
                      onClick={() => {
                        setSelection({});
                        onPage(n);
                      }}
                    >
                      {n}
                    </Button>
                  </span>
                ))
            ) : (
              <span>
                {page} / {totalPages}
              </span>
            )}
            <Button
              variant="secondary"
              size="small"
              disabled={page >= totalPages || busy}
              onClick={() => {
                setSelection({});
                onPage(page + 1);
              }}
            >
              {t('Next')}
              <ChevronRight size={15} />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
