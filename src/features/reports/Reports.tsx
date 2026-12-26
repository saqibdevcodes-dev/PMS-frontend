import { Money } from '../../components/Money';
import { toast } from 'sonner';
import { errorMessage } from '../../lib/error-messages';
import { t, useLocale } from '../../lib/i18n';
import { useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import {
  Download,
  FileText,
  SlidersHorizontal,
  RefreshCw,
  CheckCircle2,
  Printer,
} from 'lucide-react';
import { api, queryString } from '../../lib/api';
import { humanize, installmentLabel } from '../../lib/format';
import { asRows, type Row } from '../../lib/types';
import { usePreferences } from '../../stores/preferences';
import { can } from '../../stores/auth';
import { Button, PageHeading, ErrorState, EmptyState } from '../../components/ui';
import { DataTable } from '../../components/DataTable';
import { RelationSelect } from '../../components/RelationSelect';
import { Select } from '../../components/Select';
import { ProjectRequired, Unauthorized } from '../resources/ResourcePage';
import { JobStatus } from '../../components/JobStatus';
import { CustomerStatement, type AccountStatement } from './CustomerStatement';
import { exportAndDownloadReport } from '../../lib/export-download';
import { print } from '../../platform/adapter';
import { createOperation } from '../../lib/navigation';
import {
  allOption,
  expenseTypes,
  paymentMethods,
  useExpenseSettings,
} from '../expenses/expense-options';
import { ReportPicker } from './ReportPicker';
import {
  periods,
  reportDefinitions,
  reportLabel,
  reportValues,
  requestFilters,
  selectedReport,
  switchReport,
  type ReportValues,
} from './report-config';
export default function Reports() {
  useLocale();
  const projectId = usePreferences((s) => s.projectId);
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const timezone = usePreferences((s) => s.timezone);
  const projectName = usePreferences((s) => s.projectName);
  const reports = reportDefinitions(can('finance.read'));
  const report = selectedReport(reports, params.get('kind'));
  const kind = report.kind;
  const categories = useExpenseSettings(
    projectId ?? '',
    report.fields.includes('category') && can('finance.read'),
  );
  const expenseCategories = [
    ...new Set([
      ...(categories.data?.categories.map(({ name }) => name) ?? []),
      ...(categories.data?.recordedCategories ?? []),
    ]),
  ];
  const applied = reportValues(report, params, timezone);
  const defaults = reportValues(report, new URLSearchParams(), timezone);
  const [form, setForm] = useState({ key: '', values: {} as ReportValues });
  const draft = form.key === location.key ? form.values : applied;
  const setDraft = (values: ReportValues) => setForm({ key: location.key, values });
  const [pagination, setPagination] = useState({ key: '', page: 1 });
  const page = pagination.key === location.key ? pagination.page : 1;
  const setPage = (page: number) => setPagination({ key: location.key, page });
  const [jobs, _setJobs] = useState<{ id: string; projectId: string; filename: string }[]>([]);
  const filters = requestFilters(applied);
  const needsSelection = !!report.required && !applied[report.required];
  const needsSupplier = report.required === 'vendorId';
  const dirty = Object.keys(applied).some((key) => draft[key] !== applied[key]);
  const invalidDates = Boolean(draft.from && draft.to && draft.from > draft.to);
  const canReset = Object.keys(defaults).some(
    (key) => draft[key] !== defaults[key] || applied[key] !== defaults[key],
  );
  function apply(values: ReportValues) {
    if (Object.keys(applied).some((key) => values[key] !== applied[key]) || values.kind !== kind) {
      setParams(values);
    } else {
      setDraft(values);
    }
  }
  function selectReport(nextKind: string) {
    const next = reports.find((option) => option.kind === nextKind);
    if (next && next.kind !== kind) apply(switchReport(report, next, applied, timezone));
  }
  const query = useQuery({
    queryKey: ['report', projectId, filters],
    enabled: !!projectId && !needsSelection && can('reports.read'),
    queryFn: ({ signal }) =>
      api<{
        rows: Row[];
        summary: Record<string, string | boolean>;
        currency: string;
        statement?: AccountStatement;
      }>(`/projects/${projectId}/reports` + queryString(filters), { signal }),
  });
  const exportJob = useMutation({
    mutationFn: (format: 'xlsx' | 'pdf') =>
      exportAndDownloadReport({
        projectId: projectId!,
        report: filters,
        format,
        filename: `estate-${kind}.${format}`,
      }),
  });
  if (!can('reports.read')) return <Unauthorized />;
  if (!projectId) return <ProjectRequired />;
  const receivePayment =
    kind === 'outstanding' && can('payments.read') && createOperation('collections');
  const makePayment = kind === 'invoice-aging-purchase' && createOperation('supplier-payments');
  const rows = asRows(query.data?.rows);
  const keys = rows[0]
    ? Object.keys(rows[0]).filter(
        (k) => !['projectId', 'createdBy', 'receivedBy', 'requestedBy'].includes(k),
      )
    : [];
  if (
    rows.some(
      (record) =>
        Boolean(record.bookingReference) ||
        /^BKG-/i.test(String(record.reference ?? '')) ||
        Boolean(record.customerName && record.propertyNumber && record.reference),
    )
  ) {
    const leading = ['propertyNumber', 'unitNumber', 'customerName'];
    keys.sort((a, b) => {
      const rank = (key: string) =>
        leading.includes(key)
          ? leading.indexOf(key)
          : key === 'reference' || key === 'bookingReference'
            ? leading.length
            : leading.length + 1;
      return rank(a) - rank(b);
    });
  }
  return (
    <>
      <PageHeading
        eyebrow={t('Insights & analysis')}
        title={kind === 'customer-statement' ? t('Customer account statement') : t('Reports')}
        description={
          kind === 'customer-statement'
            ? t('A clear view of property bookings, verified payments and remaining balances.')
            : t('View and download project reports.')
        }
        actions={
          can('reports.export') ? (
            <>
              {query.data?.statement && (
                <Button
                  variant="secondary"
                  onClick={() => void print().catch((error) => toast.error(errorMessage(error)))}
                >
                  <Printer size={16} />
                  {t('Print')}
                </Button>
              )}
              <Button
                variant="secondary"
                busy={exportJob.isPending}
                disabled={needsSelection || !query.isSuccess}
                onClick={() => exportJob.mutate('pdf')}
              >
                <FileText size={16} />
                {t('Export PDF')}
              </Button>
              <Button
                disabled={needsSelection || !query.isSuccess}
                busy={exportJob.isPending}
                onClick={() => exportJob.mutate('xlsx')}
              >
                <Download size={16} />
                {t('Export Excel')}
              </Button>
            </>
          ) : undefined
        }
      />
      <form
        className="panel report-filters"
        onSubmit={(event) => {
          event.preventDefault();
          if (!invalidDates && dirty) apply(draft);
        }}
      >
        <div className="report-filter-title">
          <SlidersHorizontal size={18} aria-hidden />
          <strong>{t('Report filters')}</strong>
          {projectName && (
            <small>
              {t('Project')}: {projectName}
            </small>
          )}
        </div>
        <div className="report-filter-grid">
          <div className="form-field">
            <label htmlFor="report-kind">{t('Report')}</label>
            <ReportPicker reports={reports} value={kind} onChange={selectReport} />
          </div>
          {Object.hasOwn(applied, 'from') && (
            <div className="form-field">
              <label htmlFor="report-from">{t('From date')}</label>
              <input
                id="report-from"
                type="date"
                value={draft.from ?? ''}
                onChange={(event) => setDraft({ ...draft, from: event.target.value })}
              />
            </div>
          )}
          {Object.hasOwn(applied, 'to') && (
            <div className="form-field">
              <label htmlFor="report-to">
                {t(report.dates === 'as-of' ? 'As of date' : 'Through date')}
              </label>
              <input
                id="report-to"
                type="date"
                value={draft.to ?? ''}
                onChange={(event) => setDraft({ ...draft, to: event.target.value })}
              />
            </div>
          )}
          {report.fields
            .filter(
              (field) => !['bookingId', 'assignedTo'].includes(field) || Boolean(applied[field]),
            )
            .map((field) => {
              const labels = {
                phase: 'Phase',
                unitId: 'Property',
                expenseType: 'Expense type',
                category: 'Category',
                method: 'Payment method',
                expenseStatus: 'Expense status',
                search: 'Search expenses',
                granularity: 'Period',
                customerId: 'Customer',
                vendorId: 'Supplier',
                accountId: 'Account',
                bookingId: 'Booking',
                assignedTo: 'Responsible employee',
              };
              const id = 'report-' + field;
              const update = (value: string) =>
                setDraft({
                  ...draft,
                  [field]: value,
                  ...(field === 'expenseType' && value === 'GENERAL' ? { unitId: '' } : {}),
                });
              const options =
                field === 'expenseType'
                  ? [allOption('All types'), ...expenseTypes]
                  : field === 'category'
                    ? [
                        allOption('All categories'),
                        ...expenseCategories.map((name) => ({ value: name, label: name })),
                      ]
                    : field === 'method'
                      ? [allOption('All payment methods'), ...paymentMethods]
                      : field === 'expenseStatus'
                        ? [
                            { value: 'POSTED', label: 'Posted' },
                            { value: 'DRAFT', label: 'Draft' },
                            { value: 'REVERSED', label: 'Reversed' },
                            { value: 'ALL', label: 'All statuses' },
                          ]
                        : undefined;
              if (field === 'unitId' && (draft.expenseType === 'GENERAL' || !can('inventory.read')))
                return null;
              return (
                <div className="form-field" key={field}>
                  <label htmlFor={id}>
                    {t(labels[field])}
                    {field === report.required && ' *'}
                  </label>
                  {options ? (
                    <Select id={id} value={draft[field]} onChange={update} options={options} />
                  ) : field === 'phase' || field === 'search' ? (
                    <input
                      id={id}
                      placeholder={
                        field === 'phase' ? t('All phases') : t('Reference, description or payee')
                      }
                      maxLength={field === 'phase' ? 100 : 200}
                      value={draft[field] ?? ''}
                      onChange={(event) => update(event.target.value)}
                    />
                  ) : field === 'granularity' ? (
                    <Select
                      id={id}
                      value={draft.granularity}
                      onChange={update}
                      options={periods.map((value) => ({ value, label: humanize(value) }))}
                    />
                  ) : (
                    <RelationSelect
                      id={id}
                      name={field}
                      value={draft[field] ?? ''}
                      onChange={update}
                    />
                  )}
                </div>
              );
            })}
        </div>
        <div className="report-filter-actions">
          {(dirty || invalidDates) && (
            <small role="status">
              {t(
                invalidDates
                  ? 'The start date must be on or before the end date.'
                  : 'Filters have unapplied changes.',
              )}
            </small>
          )}
          <Button
            type="button"
            variant="secondary"
            disabled={!canReset}
            onClick={() => apply(defaults)}
          >
            {t('Reset filters')}
          </Button>
          <Button type="submit" disabled={!dirty || invalidDates}>
            <RefreshCw size={15} aria-hidden />
            {t('Apply filters')}
          </Button>
        </div>
      </form>
      {query.data?.summary && Object.keys(query.data.summary).length > 0 && (
        <div className="report-totals">
          {Object.entries(query.data.summary).map(([key, value]) => (
            <div key={key}>
              <span>{humanize(key)}</span>
              <strong>
                {typeof value === 'boolean' ? (
                  <>
                    <CheckCircle2 size={18} />
                    {value ? t('Balanced') : t('Out of balance')}
                  </>
                ) : ['inventory', 'inventory-report', 'inventory-valuation-fifo'].includes(kind) ? (
                  value
                ) : (
                  <Money value={value} currency={query.data.currency} />
                )}
              </strong>
            </div>
          ))}
        </div>
      )}
      {needsSelection ? (
        <div className="panel">
          <EmptyState
            title={t(needsSupplier ? 'Choose a supplier' : 'Choose a customer')}
            description={t(
              needsSupplier
                ? 'Select a supplier above and apply filters to view their ledger.'
                : 'Select a customer above and apply filters to view their account statement.',
            )}
          />
        </div>
      ) : query.data?.statement && !query.isError ? (
        <CustomerStatement statement={query.data.statement} />
      ) : (
        <div className="panel">
          <div className="panel-heading">
            <div>
              <h2>{t(reportLabel(kind))}</h2>
              <p>
                {query.data?.currency ?? t('Project currency')} {t('· Server-calculated report')}
              </p>
            </div>
          </div>
          {query.isError ? (
            <ErrorState error={query.error} retry={() => void query.refetch()} />
          ) : (
            <DataTable
              empty={
                <EmptyState
                  title={t('No records for these filters')}
                  description={t('Change the filters to view another period or selection.')}
                />
              }
              data={rows.slice((page - 1) * 25, page * 25)}
              columns={keys}
              busy={query.isLoading}
              page={page}
              total={rows.length}
              onPage={setPage}
              currency={query.data?.currency}
              actions={
                receivePayment || makePayment
                  ? (record) =>
                      receivePayment && record.bookingId ? (
                        <Button size="small" variant="secondary" asChild>
                          <Link
                            to={
                              '/collections' +
                              queryString({ bookingId: record.bookingId, create: '1' })
                            }
                          >
                            {t('Receive payment')}
                          </Link>
                        </Button>
                      ) : makePayment && record.supplierId ? (
                        <Button size="small" variant="secondary" asChild>
                          <Link
                            to={
                              '/supplier-payments' +
                              queryString({
                                vendorId: record.supplierId,
                                purchaseId: record.purchaseId,
                                create: '1',
                              })
                            }
                          >
                            {t('Make payment')}
                          </Link>
                        </Button>
                      ) : null
                  : undefined
              }
              renderCell={(column, record) => {
                if (
                  kind === 'project-expense-report' &&
                  ['total', 'paid', 'outstanding'].includes(column)
                )
                  return (
                    <Money
                      value={record[column]}
                      currency={String(record.currency ?? query.data?.currency ?? 'PKR')}
                    />
                  );
                if (
                  column === 'label' &&
                  record.label === 'Down payment' &&
                  Object.hasOwn(record, 'dueDate')
                )
                  return installmentLabel(record.label);
                return undefined;
              }}
            />
          )}
        </div>
      )}
      {jobs
        .filter((j) => j.projectId === projectId)
        .map((job) => (
          <JobStatus id={job.id} filename={job.filename} key={job.id} />
        ))}
    </>
  );
}
