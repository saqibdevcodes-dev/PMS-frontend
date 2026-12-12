import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Download, Plus, Search, Settings2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../../lib/api';
import { allPages } from '../../lib/pages';
import { exportAndDownloadReport } from '../../lib/export-download';
import { errorMessage } from '../../lib/error-messages';
import { calendarDay, date } from '../../lib/format';
import { queryClient } from '../../lib/query';
import { asRows, row, type Page, type Row } from '../../lib/types';
import { saveFile } from '../../platform/adapter';
import { can } from '../../stores/auth';
import { usePreferences } from '../../stores/preferences';
import { Money } from '../../components/Money';
import { DataTable, DisplayValue } from '../../components/DataTable';
import { Select } from '../../components/Select';
import { confirmAction } from '../../components/ConfirmDialog';
import {
  Button,
  EmptyState,
  ErrorState,
  SideSheet,
  PageHeading,
  SheetActions,
  ModalClose,
} from '../../components/ui';
import { ProjectRequired, Unauthorized } from '../resources/ResourcePage';
import { ExpenseCategoryForm, ExpenseField, ExpenseForm } from './ExpenseForms';
import {
  allOption,
  expenseTypes,
  paymentMethods,
  rowOptions,
  useExpenseOptions,
  useExpenseSettings,
} from './expense-options';
import './property-expenses.css';

type ExpensePage = Page & { summary: Record<'total' | 'property' | 'general' | 'today', string> };
const cards = [
  ['total', 'Total expenses'],
  ['property', 'Property expenses'],
  ['general', 'General expenses'],
  ['today', 'Today’s expenses'],
] as const;
const columns = [
  'reference',
  'incurredAt',
  'category',
  'description',
  'expenseType',
  'project',
  'unit',
  'paidTo',
  'amount',
  'method',
  'status',
];
const columnLabels = {
  reference: 'Expense reference',
  incurredAt: 'Expense date',
  category: 'Category',
  expenseType: 'Expense type',
  project: 'Project',
  unit: 'Property',
  paidTo: 'Paid to',
  method: 'Payment method',
};

function invalidateExpenseViews() {
  for (const key of [
    'expenses',
    'expense-history',
    'resource',
    'deal-profitability',
    'property-financial-summary',
    'report',
    'dashboard',
  ])
    void queryClient.invalidateQueries({ queryKey: [key] });
}

export default function PropertyExpensesPage() {
  const activeProject = usePreferences((state) => state.projectId);
  const activeProjectName = usePreferences((state) => state.projectName);
  const activeTimezone = usePreferences((state) => state.timezone);
  const activeCurrency = usePreferences((state) => state.currency) || 'PKR';
  const [params, setParams] = useSearchParams();
  const [projectId, setProjectId] = useState(activeProject ?? '');
  const [filters, setFilters] = useState({
    expenseType: params.get('unitId') ? 'PROPERTY' : '',
    category: '',
    unitId: params.get('unitId') ?? '',
    from: params.get('from') ?? '',
    to: params.get('to') ?? '',
    method: '',
    status: '',
    search: '',
    sort: 'desc',
  });
  const [source, setSource] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [sheet, setSheet] = useState<'create' | 'categories' | null>(
    can('finance.post') && params.get('create') === '1' ? 'create' : null,
  );
  const [selected, setSelected] = useState<Row | null>(null);
  const [format, setFormat] = useState<'xlsx' | 'pdf'>('xlsx');
  const [exporting, setExporting] = useState(false);
  const projectsQuery = useQuery({
    queryKey: ['expense-projects'],
    enabled: can('finance.read') && can('projects.read'),
    queryFn: ({ signal }) => allPages<Row>('/projects', signal),
  });
  const projects = projectsQuery.data?.length
    ? projectsQuery.data
    : activeProject
      ? [
          {
            id: activeProject,
            name: activeProjectName || 'Active project',
            timezone: activeTimezone,
            currency: activeCurrency,
          },
        ]
      : [];
  const project = projects.find(({ id }) => id === projectId);
  const currency = String(project?.currency ?? activeCurrency);
  const timezone = String(project?.timezone ?? activeTimezone);
  const projectLabel = String(project?.name ?? 'Active project');
  const readable = can('finance.read') && !!projectId;
  const setting = useExpenseSettings(projectId, readable);
  const units = useExpenseOptions(projectId, 'units', readable && can('inventory.read'));
  const entries = Object.entries(filters).filter(([, value]) => value);
  const suffix = new URLSearchParams([
    ...entries,
    ['page', String(page)],
    ['limit', String(limit)],
  ]).toString();
  const validDates = !filters.from || !filters.to || filters.from <= filters.to;
  const expenses = useQuery({
    queryKey: ['expenses', projectId, suffix],
    enabled: readable && !source && validDates,
    queryFn: ({ signal }) =>
      api<ExpensePage>('/projects/' + projectId + '/expenses?' + suffix, { signal }),
  });
  const historyParams = new URLSearchParams({
    source,
    page: String(page),
    limit: String(limit),
    ...(filters.unitId ? { unitId: filters.unitId } : {}),
  });
  const history = useQuery({
    queryKey: ['expense-history', projectId, historyParams.toString()],
    enabled: readable && !!source,
    queryFn: ({ signal }) =>
      api<Page>('/projects/' + projectId + '/expense-history?' + historyParams, { signal }),
  });
  const categories = [
    ...new Set([
      ...(setting.data?.categories.map(({ name }) => name) ?? []),
      ...(setting.data?.recordedCategories ?? []),
    ]),
  ].sort((a, b) => a.localeCompare(b));
  const filter = (key: keyof typeof filters, value: string) => {
    setFilters((current) => ({
      ...current,
      [key]: value,
      ...(key === 'expenseType' && value === 'GENERAL' ? { unitId: '' } : {}),
    }));
    setPage(1);
  };
  const close = () => {
    if (params.has('create')) {
      const next = new URLSearchParams(params);
      next.delete('create');
      setParams(next, { replace: true });
    }
    setSheet(null);
  };
  const selectProject = (id: string) => {
    setProjectId(id);
    setFilters((current) => ({ ...current, unitId: '', category: '' }));
    setPage(1);
  };
  const runExport = async () => {
    setExporting(true);
    try {
      const { status, ...criteria } = Object.fromEntries(entries);
      await exportAndDownloadReport({
        projectId,
        format,
        report: {
          kind: 'detailed-expense-report',
          ...criteria,
          expenseStatus: status || 'ALL',
        },
      });
    } catch {
      // The shared download handler displays the export error.
    } finally {
      setExporting(false);
    }
  };

  if (!can('finance.read')) return <Unauthorized />;
  if (!projectId) return <ProjectRequired />;
  const query = source ? history : expenses;

  return (
    <>
      <PageHeading
        eyebrow="Payments & expenses"
        title="Expenses"
        description="Track what each project pays for day-to-day operations and individual properties."
        actions={
          <>
            {can('settings.manage') && (
              <Button
                variant="secondary"
                onClick={() => setSheet('categories')}
                disabled={!setting.data}
              >
                <Settings2 size={16} /> Categories
              </Button>
            )}
            {can('finance.post') && (
              <Button onClick={() => setSheet('create')}>
                <Plus size={16} /> Add expense
              </Button>
            )}
          </>
        }
      />
      {!source && (
        <section className="expense-totals" aria-label="Posted expense totals">
          {cards.map(([key, label]) => (
            <div className="panel expense-total" key={key}>
              <span>{label}</span>
              <strong>
                {expenses.data ? (
                  <Money value={expenses.data.summary[key]} currency={currency} />
                ) : (
                  '—'
                )}
              </strong>
            </div>
          ))}
        </section>
      )}
      <section className="panel">
        <div className="expense-toolbar">
          <ExpenseField label="Project">
            <Select
              aria-label="Filter by project"
              options={rowOptions(projects)}
              value={projectId}
              onChange={selectProject}
            />
          </ExpenseField>
          <ExpenseField label="View">
            <Select
              aria-label="Expense view"
              value={source}
              onChange={(value) => {
                setSource(value);
                setPage(1);
              }}
              options={[
                allOption('Centralized expenses'),
                { value: 'PURCHASE', label: 'Historical purchase expenses' },
                { value: 'SALE', label: 'Historical sale expenses' },
              ]}
            />
          </ExpenseField>
          {filters.expenseType !== 'GENERAL' && can('inventory.read') && (
            <ExpenseField label="Property">
              <Select
                aria-label="Filter by property"
                value={filters.unitId}
                onChange={(value) => filter('unitId', value)}
                options={[allOption('All properties'), ...rowOptions(units.data, 'number')]}
              />
            </ExpenseField>
          )}
          {!source && (
            <>
              <ExpenseField label="Search">
                <div className="input-icon">
                  <Search size={16} />
                  <input
                    aria-label="Search expenses"
                    placeholder="Reference, description or payee"
                    maxLength={200}
                    value={filters.search}
                    onChange={(event) => filter('search', event.target.value)}
                  />
                </div>
              </ExpenseField>
              <ExpenseField label="Type">
                <Select
                  aria-label="Filter by expense type"
                  value={filters.expenseType}
                  onChange={(value) => filter('expenseType', value)}
                  options={[allOption('All types'), ...expenseTypes]}
                />
              </ExpenseField>
              <ExpenseField label="Category">
                <Select
                  aria-label="Filter by category"
                  value={filters.category}
                  onChange={(value) => filter('category', value)}
                  options={[
                    allOption('All categories'),
                    ...categories.map((value) => ({ value, label: value })),
                  ]}
                />
              </ExpenseField>
              <ExpenseField label="Payment method">
                <Select
                  aria-label="Filter by payment method"
                  value={filters.method}
                  onChange={(value) => filter('method', value)}
                  options={[allOption('All payment methods'), ...paymentMethods]}
                />
              </ExpenseField>
              <ExpenseField label="Status">
                <Select
                  aria-label="Filter by status"
                  value={filters.status}
                  onChange={(value) => filter('status', value)}
                  options={[
                    allOption('All statuses'),
                    { value: 'POSTED', label: 'Posted' },
                    { value: 'REVERSED', label: 'Reversed' },
                  ]}
                />
              </ExpenseField>
              <ExpenseField label="From">
                <input
                  type="date"
                  value={filters.from}
                  onChange={(event) => filter('from', event.target.value)}
                />
              </ExpenseField>
              <ExpenseField label="To">
                <input
                  type="date"
                  value={filters.to}
                  min={filters.from || undefined}
                  onChange={(event) => filter('to', event.target.value)}
                />
              </ExpenseField>
              <ExpenseField label="Date order">
                <Select
                  aria-label="Sort by date"
                  value={filters.sort}
                  onChange={(value) => filter('sort', value)}
                  options={[
                    { value: 'desc', label: 'Newest first' },
                    { value: 'asc', label: 'Oldest first' },
                  ]}
                />
              </ExpenseField>
              {can('reports.export') && can('reports.read') && (
                <div className="expense-export">
                  <Select
                    aria-label="Export format"
                    options={[
                      { value: 'xlsx', label: 'Excel' },
                      { value: 'pdf', label: 'PDF' },
                    ]}
                    value={format}
                    onChange={(value) => setFormat(value as typeof format)}
                  />
                  <Button
                    variant="secondary"
                    disabled={!validDates || exporting}
                    busy={exporting}
                    onClick={() => void runExport()}
                  >
                    <Download size={16} /> Export
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
        {source && (
          <p className="expense-history-note">
            Read-only costs from the original purchase or sale. These remain in the original
            financial records.
          </p>
        )}
        {!source && !validDates ? (
          <p className="expense-history-note" role="alert">
            The end date must be on or after the start date.
          </p>
        ) : query.isError ? (
          <ErrorState error={query.error} retry={() => void query.refetch()} />
        ) : (
          <DataTable
            data={query.data?.items ?? []}
            columns={source ? ['reference', 'incurredAt', 'unit', 'amount', 'status'] : columns}
            columnLabels={columnLabels}
            currency={currency}
            busy={query.isLoading}
            page={page}
            limit={limit}
            total={query.data?.pagination.total ?? 0}
            onPage={setPage}
            onLimit={(value) => {
              setLimit(value);
              setPage(1);
            }}
            onRow={setSelected}
            empty={
              <EmptyState title={source ? 'No historical costs found' : 'No expenses found'} />
            }
            actions={(record) => (
              <Button size="small" variant="secondary" onClick={() => setSelected(record)}>
                View
              </Button>
            )}
            renderCell={(column, record) => {
              if (column === 'project') return projectLabel;
              if (column === 'unit') return String(row(record.unit).number ?? '—');
              if (column === 'expenseType')
                return record.unitId ? 'Property expense' : 'General expense';
              if (column === 'paidTo')
                return String(record.paidTo ?? row(record.vendor).name ?? '—');
              if (column === 'incurredAt')
                return formatExpenseDate(record.incurredAt ?? record.date, timezone);
              return undefined;
            }}
          />
        )}
      </section>
      {sheet === 'create' && (
        <ExpenseForm
          project={projectId}
          unit={filters.unitId}
          timezone={timezone}
          projects={projects}
          onClose={close}
          onSaved={(id) => {
            close();
            if (id !== projectId) selectProject(id);
            setSource('');
            setPage(1);
            invalidateExpenseViews();
          }}
        />
      )}
      {sheet === 'categories' && setting.data && (
        <ExpenseCategoryForm
          projectId={projectId}
          categories={setting.data.categories}
          onClose={close}
        />
      )}
      {selected && (
        <ExpenseDetails
          record={selected}
          historical={!!source}
          currency={currency}
          projectId={projectId}
          timezone={timezone}
          onClose={() => setSelected(null)}
        />
      )}
    </>
  );
}

function formatExpenseDate(value: unknown, timezone: string) {
  const text = String(value ?? '');
  if (!text || Number.isNaN(Date.parse(text))) return '—';
  return date(text.length === 10 ? text : calendarDay(new Date(text), timezone));
}

function ExpenseDetails({
  record,
  historical,
  currency,
  projectId,
  timezone,
  onClose,
}: {
  record: Row;
  historical: boolean;
  currency: string;
  projectId: string;
  timezone: string;
  onClose: () => void;
}) {
  const [showReversal, setShowReversal] = useState(false);
  const [reason, setReason] = useState('');
  const reverse = useMutation({
    mutationFn: () =>
      api('/projects/' + projectId + '/expenses/' + record.id + '/reverse', {
        method: 'POST',
        body: { reason },
      }),
    onSuccess: () => {
      invalidateExpenseViews();
      toast.success('Expense reversed');
      onClose();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  const download = useMutation({
    mutationFn: async () => {
      const { url } = await api<{ url: string }>(
        '/projects/' + projectId + '/documents/' + record.documentId + '/download',
      );
      await saveFile(
        url,
        String(row(record.document).name ?? 'expense-' + record.reference + '-attachment'),
      );
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  const fields = [
    ['Date', formatExpenseDate(record.incurredAt ?? record.date, timezone)],
    ['Property', row(record.unit).number],
    ['Status', <DisplayValue name="status" value={record.status} />],
    ['Amount', <Money value={record.amount} currency={currency} />],
    ...(!historical
      ? [
          ['Type', record.unitId ? 'Property expense' : 'General expense'],
          ['Category', record.category],
          ['Description', record.description],
          ['Paid to', record.paidTo ?? row(record.vendor).name],
          ['Payment method', <DisplayValue name="method" value={record.method} />],
          ['Payment account', row(record.paymentAccount).name],
          ['Accounting treatment', <DisplayValue name="treatment" value={record.treatment} />],
          ['Journal reference', row(record.journal).reference],
        ]
      : []),
  ] as const;
  return (
    <SideSheet
      open
      title={String(record.reference ?? 'Expense details')}
      busy={reverse.isPending}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <div className="modal-body expense-sheet">
        <dl className="expense-detail">
          {fields.map(([label, value]) => (
            <div key={String(label)}>
              <dt>{String(label)}</dt>
              <dd>{(value ?? '—') as React.ReactNode}</dd>
            </div>
          ))}
        </dl>
        {historical &&
          asRows(record.items).map((item, index) => (
            <div className="expense-history-line" key={String(item.id ?? index)}>
              <span>{String(item.name ?? item.category ?? 'Expense')}</span>
              <Money value={item.amount} currency={currency} />
            </div>
          ))}
        {!historical && Boolean(record.documentId) && can('documents.read') && (
          <Button variant="secondary" busy={download.isPending} onClick={() => download.mutate()}>
            Download supporting document
          </Button>
        )}
        {showReversal && (
          <ExpenseField label="Reason for reversal">
            <textarea
              value={reason}
              maxLength={1000}
              onChange={(event) => setReason(event.target.value)}
            />
          </ExpenseField>
        )}
        <SheetActions>
          <div className="form-footer">
            <ModalClose asChild>
              <Button variant="secondary">Close</Button>
            </ModalClose>
            {!historical && record.status === 'POSTED' && can('finance.reverse') && (
              <Button
                variant="danger"
                busy={reverse.isPending}
                disabled={reverse.isPending || (showReversal && reason.trim().length < 3)}
                onClick={async () => {
                  if (!showReversal) {
                    setShowReversal(true);
                    return;
                  }
                  if (
                    await confirmAction({
                      title: 'Reverse expense?',
                      description:
                        'The system will post a reversing journal and retain the original expense.',
                      confirm: 'Reverse expense',
                    })
                  )
                    reverse.mutate();
                }}
              >
                Reverse expense
              </Button>
            )}
          </div>
        </SheetActions>
      </div>
    </SideSheet>
  );
}
