import { useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useEffect } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Download, Plus, Settings2, ReceiptText, Paperclip, WalletCards } from 'lucide-react';
import { toast } from 'sonner';
import { api, queryString } from '../../lib/api';
import { allPages } from '../../lib/pages';
import { exportAndDownloadReport } from '../../lib/export-download';
import { errorMessage } from '../../lib/error-messages';
import { calendarDay } from '../../lib/format';
import { exactMoney } from '../../lib/exact-money';
import { queryClient } from '../../lib/query';
import { asRows, row, type Page, type Row } from '../../lib/types';
import { saveFile } from '../../platform/adapter';
import { can } from '../../stores/auth';
import { usePreferences } from '../../stores/preferences';
import { Money } from '../../components/Money';
import { DataTable, DisplayValue } from '../../components/DataTable';
import { Select } from '../../components/Select';
import {
  Button,
  EmptyState,
  ErrorState,
  SideSheet,
  PageHeading,
  SheetActions,
  Skeleton,
} from '../../components/ui';
import { ProjectRequired, Unauthorized } from '../resources/ResourcePage';
import { JournalVoucher } from '../resources/JournalVoucher';
import { ExpenseCategoryForm, ExpenseField, ExpenseForm, textValue } from './ExpenseForms';
import { VoucherForm, VoucherView } from './PaymentVouchers';
import {
  allOption,
  payeeTypes,
  paymentMethods,
  paymentStatuses,
  rowOptions,
  useExpenseOptions,
  useExpenseSettings,
} from './expense-options';
import './property-expenses.css';
import './expense-details.css';

const cards = [
  ['total', 'Total expenses'],
  ['paid', 'Total paid'],
  ['outstanding', 'Outstanding payments'],
  ['operating', 'Operating expenses'],
  ['buybacks', 'Property buybacks'],
  ['refunds', 'Customer refunds'],
] as const;
type ExpensePage = Page & { summary: Record<(typeof cards)[number][0], string> };
const labels = {
  reference: 'Reference number',
  incurredAt: 'Date',
  title: 'Expense title',
  project: 'Project',
  unit: 'Property',
  paidTo: 'Payee',
  payeeName: 'Payee',
  amount: 'Total amount',
  paid: 'Paid amount',
  outstanding: 'Remaining amount',
  paymentStatus: 'Payment status',
  paidAt: 'Voucher date',
  method: 'Payment method',
};
const columns = [
  'reference',
  'incurredAt',
  'title',
  'category',
  'project',
  'paidTo',
  'amount',
  'paid',
  'outstanding',
  'paymentStatus',
];
const voucherColumns = ['reference', 'paidAt', 'payeeName', 'amount', 'method', 'status'];
type Sheet = {
  kind: 'form' | 'details' | 'payment' | 'voucher' | 'legacy' | 'categories';
  id?: string;
  seed?: Row;
};

function invalidateExpenseViews() {
  for (const key of [
    'expenses',
    'expense-detail',
    'expense-history',
    'expense-payees',
    'expense-related',
    'payment-vouchers',
    'payment-voucher',
    'voucher-candidates',
    'resource',
    'deal-profitability',
    'property-financial-summary',
    'report',
    'dashboard',
    'customer-statement',
    'booking-commission',
    'detail',
    'supplier-statement',
    'portfolio',
  ])
    void queryClient.invalidateQueries({ queryKey: [key] });
}

export function expenseDate(value: unknown, timezone: string) {
  const raw = textValue(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  return raw ? calendarDay(new Date(raw), timezone) : '';
}

export default function PropertyExpensesPage() {
  const prefs = usePreferences();
  const [params, setParams] = useSearchParams();
  const [projectId, setProjectId] = useState(prefs.projectId ?? '');
  const [filters, setFilters] = useState({
    unitId: params.get('unitId') ?? '',
    from: params.get('from') ?? '',
    to: params.get('to') ?? '',
    category: '',
    method: '',
    paymentStatus: '',
    payeeType: params.get('payeeType') ?? '',
    payeeKey: params.get('payeeKey') ?? '',
    search: '',
  });
  const [source, setSource] = useState('');
  const [tab, setTab] = useState<'expenses' | 'vouchers' | 'history'>('expenses');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [sheet, setSheet] = useState<Sheet | null>(
    can('finance.post') && params.get('create') === '1' ? { kind: 'form' } : null,
  );
  const [format, setFormat] = useState<'xlsx' | 'pdf'>('xlsx');
  const [exporting, setExporting] = useState(false);
  const readable = can('finance.read') && !!projectId;
  const linkedId = params.get('expenseId');
  const linkedExpense = useQuery({
    queryKey: ['linked-expense', projectId, linkedId],
    enabled: readable && Boolean(linkedId),
    queryFn: () => api<Row>(`/projects/${projectId}/expenses/${linkedId}`),
  });
  useEffect(() => {
    if (!linkedId || !linkedExpense.data) return;
    const item = linkedExpense.data;
    const pay = params.get('pay') === '1' && can('finance.post');
    setSheet(
      pay
        ? {
            kind: 'payment',
            seed: {
              ...item,
              outstanding: exactMoney(item.amount).minus(exactMoney(item.paidAmount)).toFixed(2),
            },
          }
        : { kind: 'details', id: linkedId, seed: item },
    );
    const next = new URLSearchParams(params);
    next.delete('expenseId');
    next.delete('pay');
    setParams(next, { replace: true });
  }, [linkedId, linkedExpense.data, params, setParams]);
  const projectsQuery = useQuery({
    queryKey: ['expense-projects'],
    enabled: can('finance.read') && can('projects.read'),
    queryFn: ({ signal }) => allPages<Row>('/projects', signal),
  });
  const projects = projectsQuery.data?.length
    ? projectsQuery.data
    : prefs.projectId
      ? [
          {
            id: prefs.projectId,
            name: prefs.projectName || 'Active project',
            timezone: prefs.timezone,
            currency: prefs.currency,
          },
        ]
      : [];
  const project = projects.find(({ id }) => id === projectId);
  const currency = textValue(project?.currency) || prefs.currency || 'PKR';
  const timezone = textValue(project?.timezone) || prefs.timezone || 'Asia/Karachi';
  const setting = useExpenseSettings(projectId, readable);
  const properties = useExpenseOptions(projectId, 'units', readable && can('inventory.read'));
  const payees = useQuery({
    queryKey: ['expense-payees', projectId, filters.payeeType],
    enabled: readable && tab !== 'history',
    queryFn: async ({ signal }) => {
      const items: Row[] = [];
      for (let page = 1; ; page++) {
        const response = await api<{ items: Row[]; hasMore: boolean }>(
          '/projects/' +
            projectId +
            '/expense-payees' +
            queryString({ type: filters.payeeType, limit: 100, page }),
          { signal },
        );
        items.push(...response.items);
        if (!response.hasMore) return items;
      }
    },
  });
  const validDates = !filters.from || !filters.to || filters.from <= filters.to;
  const paramsForExpenses = queryString({ ...filters, page, limit });
  const paramsForVouchers = queryString({
    payeeKey: filters.payeeKey,
    payeeType: filters.payeeType,
    method: filters.method,
    from: filters.from,
    to: filters.to,
    search: filters.search,
    page,
    limit,
  });
  const paramsForHistory = queryString({
    source: source || 'PURCHASE',
    unitId: filters.unitId,
    page,
    limit,
  });
  const expenses = useQuery({
    queryKey: ['expenses', projectId, paramsForExpenses],
    enabled: readable && tab === 'expenses' && validDates,
    queryFn: ({ signal }) =>
      api<ExpensePage>('/projects/' + projectId + '/expenses' + paramsForExpenses, { signal }),
  });
  const vouchers = useQuery({
    queryKey: ['payment-vouchers', projectId, paramsForVouchers],
    enabled: readable && tab === 'vouchers' && validDates,
    queryFn: ({ signal }) =>
      api<Page>('/projects/' + projectId + '/payment-vouchers' + paramsForVouchers, { signal }),
  });
  const history = useQuery({
    queryKey: ['expense-history', projectId, paramsForHistory],
    enabled: readable && tab === 'history',
    queryFn: ({ signal }) =>
      api<Page>('/projects/' + projectId + '/expense-history' + paramsForHistory, { signal }),
  });
  const detail = useQuery({
    queryKey: ['expense-detail', projectId, sheet?.id],
    enabled: readable && (sheet?.kind === 'details' || sheet?.kind === 'form') && !!sheet.id,
    queryFn: ({ signal }) =>
      api<Row>('/projects/' + projectId + '/expenses/' + sheet?.id, { signal }),
  });
  const categories = [
    ...new Set([
      ...(setting.data?.categories.map((entry) => entry.name) ?? []),
      ...(setting.data?.recordedCategories ?? []),
    ]),
  ].sort((a, b) => a.localeCompare(b));
  const filter = (key: keyof typeof filters, value: string) => {
    setFilters((current) => ({
      ...current,
      [key]: value,
      ...(key === 'payeeType' ? { payeeKey: '' } : {}),
    }));
    setPage(1);
  };
  const selectProject = (id: string) => {
    setProjectId(id);
    setFilters((current) => ({ ...current, unitId: '', category: '', payeeKey: '' }));
    setPage(1);
  };
  const close = () => {
    setSheet(null);
    if (params.has('create')) {
      const next = new URLSearchParams(params);
      next.delete('create');
      setParams(next, { replace: true });
    }
  };
  async function runExport() {
    setExporting(true);
    try {
      const criteria = Object.fromEntries(Object.entries(filters).filter(([, value]) => value));
      await exportAndDownloadReport({
        projectId,
        format,
        report:
          tab === 'vouchers'
            ? {
                kind: 'payment-voucher-register',
                ...Object.fromEntries(
                  Object.entries(criteria).filter(([key]) =>
                    ['payeeKey', 'payeeType', 'method', 'from', 'to', 'search'].includes(key),
                  ),
                ),
              }
            : { kind: 'detailed-expense-report', ...criteria, expenseStatus: 'ALL' },
      });
    } catch {
      // The shared export handler displays errors.
    } finally {
      setExporting(false);
    }
  }

  if (!can('finance.read')) return <Unauthorized />;
  if (!projectId && !projects.length) return <ProjectRequired />;
  const query = tab === 'expenses' ? expenses : tab === 'vouchers' ? vouchers : history;
  const personOptions = [allOption('All payees'), ...rowOptions(payees.data)];
  const setMode = (mode: typeof tab) => {
    setTab(mode);
    setPage(1);
  };
  const showDetail = (record: Row) =>
    setSheet(
      tab === 'vouchers'
        ? { kind: 'voucher', id: record.id }
        : tab === 'history'
          ? { kind: 'details', seed: record }
          : { kind: 'details', id: record.id },
    );
  return (
    <>
      <PageHeading
        title="Expenses"
        description="Manage project expenses, outstanding balances and payment vouchers."
        actions={
          <>
            {can('settings.manage') && (
              <Button
                variant="secondary"
                disabled={!setting.data}
                onClick={() => setSheet({ kind: 'categories' })}
              >
                <Settings2 size={16} /> Categories
              </Button>
            )}
            {can('finance.post') && (
              <Button disabled={!projectId} onClick={() => setSheet({ kind: 'form' })}>
                <Plus size={16} /> Add expense
              </Button>
            )}
          </>
        }
      />
      {tab === 'expenses' && (
        <div className="expense-totals">
          {cards.map(([key, label]) => (
            <div className="card expense-total" key={key}>
              <span>{label}</span>
              <strong>
                {expenses.isLoading ? (
                  '…'
                ) : expenses.data ? (
                  <Money value={expenses.data.summary[key]} currency={currency} />
                ) : (
                  '—'
                )}
              </strong>
            </div>
          ))}
        </div>
      )}
      <section className="card">
        <nav className="expense-tabs" aria-label="Expense registers">
          <Button
            variant={tab === 'expenses' ? 'primary' : 'secondary'}
            onClick={() => setMode('expenses')}
          >
            Expenses
          </Button>
          <Button
            variant={tab === 'vouchers' ? 'primary' : 'secondary'}
            onClick={() => setMode('vouchers')}
          >
            Payment vouchers
          </Button>
          <Button
            variant={tab === 'history' ? 'primary' : 'secondary'}
            onClick={() => setMode('history')}
          >
            Historical costs
          </Button>
        </nav>
        <div className="expense-toolbar">
          <ExpenseField label="Project">
            <Select
              aria-label="Filter by project"
              value={projectId}
              onChange={selectProject}
              options={
                projectId
                  ? rowOptions(projects)
                  : [allOption('Choose a project'), ...rowOptions(projects)]
              }
            />
          </ExpenseField>
          {tab !== 'vouchers' && (can('inventory.read') || !!filters.unitId) && (
            <ExpenseField label="Property">
              <Select
                aria-label="Filter by property"
                value={filters.unitId}
                onChange={(value) => filter('unitId', value)}
                options={[allOption('All properties'), ...rowOptions(properties.data, 'number')]}
              />
            </ExpenseField>
          )}
          {tab === 'history' ? (
            <ExpenseField label="Source">
              <Select
                aria-label="Historical expense source"
                value={source || 'PURCHASE'}
                options={[
                  { value: 'PURCHASE', label: 'Historical purchase expenses' },
                  { value: 'SALE', label: 'Historical selling expenses' },
                ]}
                onChange={(value) => {
                  setSource(value);
                  setPage(1);
                }}
              />
            </ExpenseField>
          ) : (
            <>
              <ExpenseField label="Search">
                <input
                  value={filters.search}
                  onChange={(e) => filter('search', e.target.value)}
                  placeholder={tab === 'expenses' ? 'Search expenses' : 'Search vouchers'}
                />
              </ExpenseField>
              {tab === 'expenses' && (
                <>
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
                  <ExpenseField label="Payment status">
                    <Select
                      aria-label="Filter by payment status"
                      value={filters.paymentStatus}
                      onChange={(value) => filter('paymentStatus', value)}
                      options={[allOption('All statuses'), ...paymentStatuses]}
                    />
                  </ExpenseField>
                </>
              )}
              <ExpenseField label="Payee type">
                <Select
                  aria-label="Filter by payee type"
                  value={filters.payeeType}
                  onChange={(value) => filter('payeeType', value)}
                  options={[allOption('All payee types'), ...payeeTypes]}
                />
              </ExpenseField>
              <ExpenseField label="Payee">
                <Select
                  aria-label="Filter by payee"
                  options={personOptions}
                  value={filters.payeeKey}
                  onChange={(value) => filter('payeeKey', value)}
                />
              </ExpenseField>
              <ExpenseField label="Payment method">
                <Select
                  aria-label="Filter by payment method"
                  value={filters.method}
                  onChange={(value) => filter('method', value)}
                  options={[allOption('All methods'), ...paymentMethods]}
                />
              </ExpenseField>
              <ExpenseField label="From">
                <input
                  type="date"
                  value={filters.from}
                  onChange={(e) => filter('from', e.target.value)}
                />
              </ExpenseField>
              <ExpenseField label="To">
                <input
                  type="date"
                  min={filters.from || undefined}
                  value={filters.to}
                  onChange={(e) => filter('to', e.target.value)}
                />
              </ExpenseField>
              {can('reports.export') && can('reports.read') && (
                <div className="expense-export">
                  <Select
                    aria-label="Export format"
                    value={format}
                    options={[
                      { value: 'xlsx', label: 'Excel' },
                      { value: 'pdf', label: 'PDF' },
                    ]}
                    onChange={(value) => setFormat(value as typeof format)}
                  />
                  <Button
                    variant="secondary"
                    disabled={!projectId || !validDates}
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
        {tab !== 'history' && !validDates ? (
          <p className="expense-history-note" role="alert">
            The end date must be on or after the start date.
          </p>
        ) : query.error ? (
          <ErrorState error={query.error} retry={() => void query.refetch()} />
        ) : (
          <DataTable
            data={query.data?.items ?? []}
            columns={
              tab === 'vouchers'
                ? voucherColumns
                : tab === 'history'
                  ? ['reference', 'incurredAt', 'unit', 'amount', 'status']
                  : columns
            }
            columnLabels={labels}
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
            onRow={showDetail}
            empty={
              <EmptyState
                title={
                  tab === 'vouchers'
                    ? 'No payment vouchers found'
                    : tab === 'history'
                      ? 'No historical costs found'
                      : 'No expenses found'
                }
              />
            }
            actions={(item) => (
              <div className="expense-row-actions">
                <Button size="small" variant="secondary" onClick={() => showDetail(item)}>
                  {tab === 'vouchers' ? 'View voucher' : 'View details'}
                </Button>
                {tab === 'expenses' && can('finance.post') && item.status === 'DRAFT' && (
                  <Button
                    size="small"
                    variant="secondary"
                    onClick={() => setSheet({ kind: 'form', id: item.id })}
                  >
                    Edit draft
                  </Button>
                )}
                {tab === 'expenses' &&
                  can('finance.post') &&
                  !row(item.dealerCommission).requiresReview &&
                  exactMoney(item.outstanding).gt(0) && (
                    <Button
                      size="small"
                      variant="secondary"
                      onClick={() => setSheet({ kind: 'payment', seed: item })}
                    >
                      Record payment
                    </Button>
                  )}
              </div>
            )}
            renderCell={(column, item) => {
              if (column === 'project') return textValue(project?.name);
              if (column === 'unit') return textValue(row(item.unit).number) || '—';
              if (column === 'title') return textValue(item.title ?? item.description);
              if (column === 'paidTo')
                return textValue(item.paidTo ?? row(item.vendor).name) || '—';
              if (column === 'incurredAt' || column === 'paidAt')
                return expenseDate(item[column] ?? item.date, timezone);
              if (column === 'paymentStatus')
                return (
                  paymentStatuses.find((status) => status.value === item.paymentStatus)?.label ??
                  textValue(item.status)
                );
              if (column === 'outstanding' || column === 'paid')
                return <Money value={item[column]} currency={currency} />;
              return undefined;
            }}
          />
        )}
      </section>
      {sheet?.kind === 'categories' && setting.data && (
        <ExpenseCategoryForm
          key={projectId}
          projectId={projectId}
          categories={setting.data.categories}
          company={setting.data.company}
          onClose={close}
        />
      )}
      {sheet?.kind === 'form' && (!sheet.id || detail.data) && (
        <ExpenseForm
          key={sheet.id ?? 'new'}
          project={projectId}
          projects={projects}
          timezone={timezone}
          unit={filters.unitId}
          record={sheet.id ? detail.data : undefined}
          onClose={close}
          onSaved={(id, voucherId) => {
            invalidateExpenseViews();
            if (id !== projectId) selectProject(id);
            close();
            if (voucherId) setSheet({ kind: 'voucher', id: voucherId });
          }}
        />
      )}
      {sheet?.kind === 'details' && (sheet.id ? detail.data : sheet.seed) && (
        <ExpenseDetails
          key={sheet.id ?? textValue(sheet.seed?.reference)}
          record={(sheet.id ? detail.data : sheet.seed)!}
          historical={!sheet.id}
          projectId={projectId}
          currency={currency}
          timezone={timezone}
          onClose={close}
          onVoucher={(id) => setSheet({ kind: 'voucher', id })}
          onJournal={(id) => setSheet({ kind: 'legacy', id })}
          onEdit={(id) => setSheet({ kind: 'form', id })}
          onPay={(seed) => setSheet({ kind: 'payment', seed })}
        />
      )}
      {sheet?.kind === 'payment' && sheet.seed && (
        <VoucherForm
          projectId={projectId}
          seed={sheet.seed}
          currency={currency}
          timezone={timezone}
          onClose={close}
          onSaved={(id) => {
            invalidateExpenseViews();
            setSheet({ kind: 'voucher', id });
          }}
        />
      )}
      {sheet?.kind === 'voucher' && sheet.id && (
        <VoucherView
          projectId={projectId}
          id={sheet.id}
          onClose={close}
          onChanged={invalidateExpenseViews}
        />
      )}
      {sheet?.kind === 'legacy' && sheet.id && (
        <JournalVoucher id={sheet.id} project={projectId} onClose={close} />
      )}
      {(sheet?.kind === 'details' || sheet?.kind === 'form') && sheet.id && !detail.data && (
        <SideSheet open title="Expense details" onOpenChange={(open) => !open && close()}>
          {detail.error ? (
            <ErrorState error={detail.error} retry={() => void detail.refetch()} />
          ) : (
            <Skeleton />
          )}
        </SideSheet>
      )}
    </>
  );
}

function ExpenseDetails({
  record,
  historical,
  projectId,
  currency,
  timezone,
  onClose,
  onEdit,
  onPay,
  onVoucher,
  onJournal,
}: {
  record: Row;
  historical: boolean;
  projectId: string;
  currency: string;
  timezone: string;
  onClose: () => void;
  onEdit: (id: string) => void;
  onPay: (row: Row) => void;
  onVoucher: (id: string) => void;
  onJournal: (id: string) => void;
}) {
  const [action, setAction] = useState<'reverse' | 'complete-buyback' | ''>('');
  const [reason, setReason] = useState('');
  const mutation = useMutation({
    mutationFn: () =>
      api('/projects/' + projectId + '/expenses/' + record.id + '/' + action, {
        method: 'POST',
        body: { reason },
      }),
    onSuccess: () => {
      toast.success(
        action === 'reverse' ? 'Expense reversed' : 'Ownership returned to the company',
      );
      invalidateExpenseViews();
      setAction('');
      setReason('');
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  const download = useMutation({
    mutationFn: async (doc: Row) => {
      const { url } = await api<{ url: string }>(
        '/projects/' + projectId + '/documents/' + doc.id + '/download',
      );
      await saveFile(url, textValue(doc.name) || 'Expense attachment');
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  const outstanding =
    record.status === 'POSTED'
      ? exactMoney(record.amount).minus(exactMoney(record.paidAmount)).toFixed(2)
      : '0.00';
  const displayDate = (value: unknown) => {
    const day = expenseDate(value, timezone);
    return day
      ? new Intl.DateTimeFormat('en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          timeZone: 'UTC',
        }).format(new Date(day + 'T12:00:00Z'))
      : '';
  };
  const fields: [string, ReactNode][] = [
    ['Expense date', displayDate(record.incurredAt ?? record.date)],
    ['Property', textValue(row(record.unit).number)],
  ];
  if (!historical)
    fields.push(
      ['Category', textValue(record.category)],
      ['Payee', textValue(record.paidTo ?? row(record.vendor).name)],
      ['Booking reference', textValue(row(record.booking).reference)],
      ['Supplier purchase', textValue(row(record.purchase).reference)],
      ['Ownership transferred', displayDate(record.completedAt)],
    );
  const attachments = [
    ...asRows(record.attachments).map((item) => row(item.document)),
    ...(record.document ? [row(record.document)] : []),
  ];
  return (
    <SideSheet
      open
      title={textValue(record.reference) || 'Expense details'}
      description={textValue(record.title)}
      size="wide"
      onOpenChange={(open) => !open && onClose()}
      busy={mutation.isPending}
    >
      <div className="modal-body expense-sheet expense-detail-sheet">
        <div className="expense-detail-status">
          <DisplayValue name="status" value={record.status} />
          {!historical && (
            <span>
              {paymentStatuses.find((item) => item.value === record.paymentStatus)?.label ??
                textValue(record.paymentStatus)}
            </span>
          )}
        </div>
        <div className={'expense-financials' + (historical ? ' expense-financials-single' : '')}>
          <div className="expense-balance-card">
            <span>Total expense</span>
            <Money value={record.amount} currency={currency} />
          </div>
          {!historical && (
            <>
              <div className="expense-balance-card">
                <span>Paid amount</span>
                <Money value={record.paidAmount} currency={currency} />
              </div>
              <div className="expense-balance-card expense-balance-remaining">
                <span>Remaining amount</span>
                <Money value={outstanding} currency={currency} />
              </div>
            </>
          )}
        </div>
        <section className="expense-detail-section">
          <h3>Expense information</h3>
          <dl className="expense-detail expense-detail-facts">
            {fields
              .filter(([, value]) => value)
              .map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
          </dl>
          {!historical && (record.description || record.remarks) ? (
            <dl className="expense-detail-notes">
              {record.description ? (
                <div>
                  <dt>Description</dt>
                  <dd>{textValue(record.description)}</dd>
                </div>
              ) : null}
              {record.remarks ? (
                <div>
                  <dt>Remarks</dt>
                  <dd>{textValue(record.remarks)}</dd>
                </div>
              ) : null}
            </dl>
          ) : null}
        </section>
        {historical &&
          asRows(record.items).map((item, index) => (
            <div className="expense-history-line" key={item.id ?? index}>
              <span>{textValue(item.name ?? item.category)}</span>
              <Money value={item.amount} currency={currency} />
            </div>
          ))}
        {can('documents.read') && attachments.length > 0 && (
          <section className="expense-detail-section">
            <h3>
              <Paperclip size={16} />
              Attachments <span className="expense-section-count">{attachments.length}</span>
            </h3>
            <div className="expense-detail-attachments">
              {attachments.map((doc) => (
                <Button
                  key={doc.id}
                  variant="secondary"
                  busy={download.isPending}
                  onClick={() => download.mutate(doc)}
                >
                  <Download size={14} />
                  {textValue(doc.name)}
                </Button>
              ))}
            </div>
          </section>
        )}
        {!historical && (
          <>
            <section className="expense-detail-section">
              <h3>
                <WalletCards size={16} />
                Payment history{' '}
                <span className="expense-section-count">{asRows(record.allocations).length}</span>
              </h3>
              {asRows(record.allocations).map((item) => {
                const voucher = row(item.voucher);
                return (
                  <div className="expense-payment-row" key={textValue(voucher.id)}>
                    <div className="expense-payment-info">
                      <strong>{textValue(voucher.reference)}</strong>
                      <small>
                        {displayDate(voucher.paidAt)}
                        {voucher.method
                          ? ' · ' + textValue(voucher.method).replaceAll('_', ' ').toLowerCase()
                          : ''}
                      </small>
                      <DisplayValue name="status" value={voucher.status} />
                    </div>
                    <Money value={item.amount} currency={currency} showWords={false} />
                    <Button
                      variant="secondary"
                      size="small"
                      onClick={() => onVoucher(textValue(voucher.id))}
                    >
                      View voucher
                    </Button>
                  </div>
                );
              })}
              {record.kind === 'LEGACY' && record.journalId ? (
                <Button variant="secondary" onClick={() => onJournal(textValue(record.journalId))}>
                  Print original voucher
                </Button>
              ) : (
                !asRows(record.allocations).length && (
                  <div className="expense-payments-empty">
                    <span className="expense-empty-icon">
                      <ReceiptText size={20} />
                    </span>
                    <div>
                      <strong>No payments recorded</strong>
                      <p>
                        {exactMoney(outstanding).gt(0)
                          ? 'Record a payment to create the first voucher.'
                          : 'Payment vouchers will appear here.'}
                      </p>
                    </div>
                  </div>
                )
              )}
            </section>
            {action && (
              <ExpenseField
                label={action === 'reverse' ? 'Reason for reversal' : 'Ownership transfer remarks'}
              >
                <textarea
                  maxLength={1000}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </ExpenseField>
            )}
            {mutation.error && <p role="alert">{errorMessage(mutation.error)}</p>}
            <SheetActions>
              <div className="form-footer expense-detail-footer">
                <Button variant="secondary" onClick={onClose} disabled={mutation.isPending}>
                  Close
                </Button>
                <div className="expense-detail-footer-actions">
                  {record.status === 'DRAFT' && can('finance.post') && (
                    <Button onClick={() => onEdit(record.id!)}>Edit draft</Button>
                  )}
                  {exactMoney(outstanding).gt(0) &&
                    can('finance.post') &&
                    !row(record.dealerCommission).requiresReview && (
                      <Button onClick={() => onPay({ ...record, outstanding })}>
                        <WalletCards size={15} />
                        Record payment
                      </Button>
                    )}
                  {record.kind === 'BUYBACK' &&
                    record.status === 'POSTED' &&
                    !record.completedAt &&
                    can('transfers.approve') && (
                      <Button
                        variant="secondary"
                        busy={mutation.isPending}
                        disabled={action === 'complete-buyback' && reason.trim().length < 3}
                        onClick={() => {
                          if (action === 'complete-buyback') mutation.mutate();
                          else {
                            setAction('complete-buyback');
                            setReason('');
                          }
                        }}
                      >
                        {action === 'complete-buyback'
                          ? 'Confirm ownership transfer'
                          : 'Complete buyback'}
                      </Button>
                    )}
                  {record.status === 'POSTED' &&
                    can('finance.reverse') &&
                    !record.dealerCommission &&
                    record.kind !== 'DEALER_COMMISSION' &&
                    (record.kind !== 'BUYBACK' ||
                      !record.completedAt ||
                      can('transfers.approve')) && (
                      <Button
                        variant="danger"
                        busy={mutation.isPending}
                        disabled={action === 'reverse' && reason.trim().length < 3}
                        onClick={() => {
                          if (action === 'reverse') mutation.mutate();
                          else {
                            setAction('reverse');
                            setReason('');
                          }
                        }}
                      >
                        {action === 'reverse' ? 'Confirm reversal' : 'Reverse transaction'}
                      </Button>
                    )}
                </div>
              </div>
            </SheetActions>
          </>
        )}
      </div>
    </SideSheet>
  );
}
