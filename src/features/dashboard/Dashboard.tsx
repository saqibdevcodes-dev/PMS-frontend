import { Money } from '../../components/Money';
import { t, useLocale } from '../../lib/i18n';
import { useState, lazy, Suspense } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import Decimal from 'decimal.js';
import {
  ArrowUpRight,
  Building2,
  Wallet,
  CircleDollarSign,
  CalendarDays,
  ArrowRight,
  RefreshCw,
  Clock3,
  ShieldCheck,
  ChartNoAxesCombined,
} from 'lucide-react';
import { api, queryString } from '../../lib/api';
import { usePreferences } from '../../stores/preferences';
import { useAuth, can } from '../../stores/auth';
import { asRows, row, type Row } from '../../lib/types';
import { date, humanize, calendarDay, moneyWithWords } from '../../lib/format';
import { Button, PageHeading, EmptyState, ErrorState, Skeleton, Modal } from '../../components/ui';
import { DataTable } from '../../components/DataTable';
import { Select } from '../../components/Select';
import { ProjectRequired } from '../resources/ResourcePage';
import { chartColors as colors } from '../../lib/chart-colors';
import { BrandLogo } from '../../components/BrandLogo';
import { InstallmentCalendar } from './InstallmentCalendar';
import { PropertyDealProfitability } from './PropertyDealProfitability';
import { workflowShortcuts } from '../../lib/navigation';
import { ProjectLandUse } from '../../components/ProjectLandUse';
const CollectionChart = lazy(() =>
  import('./Charts').then((m) => ({ default: m.CollectionChart })),
);
const InventoryChart = lazy(() => import('./Charts').then((m) => ({ default: m.InventoryChart })));
const AgeingChart = lazy(() => import('./Charts').then((m) => ({ default: m.AgeingChart })));
function DashboardShortcuts() {
  const actions = workflowShortcuts();
  if (!actions.length) return null;
  return (
    <nav className="dashboard-shortcuts" aria-label={t('Quick actions')}>
      {actions.map((action, index) => (
        <Button key={action.to} variant={index === 0 ? 'primary' : 'secondary'} asChild>
          <Link to={action.to}>
            <action.icon size={16} aria-hidden />
            {t(action.label)}
          </Link>
        </Button>
      ))}
    </nav>
  );
}

export default function Dashboard() {
  useLocale();
  const projectId = usePreferences((s) => s.projectId);
  const projectName = usePreferences((s) => s.projectName);
  const user = useAuth((s) => s.user)!;
  const navigate = useNavigate();
  const [phase, setPhase] = useState('');
  const [days, setDays] = useState(30);
  const [drilldown, setDrilldown] = useState<
    'booked' | 'receivables' | 'collections' | 'defaulters' | null
  >(null);
  const to = calendarDay(new Date());
  const from = new Date(Date.parse(to + 'T00:00:00Z') - (days - 1) * 86400000)
    .toISOString()
    .slice(0, 10);
  const root = `/projects/${projectId}`;
  const summary = useQuery({
    queryKey: ['dashboard', projectId, phase],
    enabled: !!projectId && can('reports.read'),
    queryFn: ({ signal }) => api<Row>(root + '/dashboard' + queryString({ phase }), { signal }),
  });
  const expenseTotals = useQuery({
    queryKey: ['expenses', projectId, 'dashboard-today'],
    enabled: !!projectId && can('reports.read') && can('finance.read'),
    queryFn: ({ signal }) =>
      api<{ summary: { today: string } }>(root + '/expenses?limit=1', { signal }),
  });
  const drilldownQuery = useQuery<Row[]>({
    queryKey: ['dashboard-drilldown', projectId, drilldown],
    enabled: !!projectId && !!drilldown,
    queryFn: async ({ signal }) => {
      if (drilldown === 'booked') {
        const res = await api<Row[] | { items: Row[] }>(
          root + '/bookings?limit=50&status=CONFIRMED',
          { signal },
        );
        return Array.isArray(res) ? res : (res?.items ?? []);
      }
      if (drilldown === 'receivables') {
        const res = await api<{ rows: Row[] }>(root + '/reports?kind=outstanding', {
          signal,
        });
        return res?.rows ?? [];
      }
      if (drilldown === 'collections') {
        const res = await api<Row[] | { items: Row[] }>(
          root + '/payments?status=CLEARED&limit=50',
          { signal },
        );
        return Array.isArray(res) ? res : (res?.items ?? []);
      }
      if (drilldown === 'defaulters') {
        const res = await api<{ rows: Row[] }>(root + '/reports?kind=defaulters', {
          signal,
        });
        return res?.rows ?? [];
      }
      return [];
    },
  });
  const collections = useQuery({
    queryKey: ['dashboard-collections', projectId, from, to, phase],
    enabled: !!projectId && can('reports.read'),
    queryFn: ({ signal }) =>
      api<Row>(root + '/reports' + queryString({ kind: 'collections', from, to, phase }), {
        signal,
      }),
  });
  const ageing = useQuery({
    queryKey: ['dashboard-ageing', projectId, phase],
    enabled: !!projectId && can('reports.read'),
    queryFn: ({ signal }) =>
      api<Row>(root + '/reports' + queryString({ kind: 'ageing', phase }), { signal }),
  });
  const bookings = useQuery({
    queryKey: ['dashboard-bookings', projectId],
    enabled: !!projectId && can('bookings.read'),
    queryFn: ({ signal }) => api(root + '/bookings?limit=5', { signal }),
  });
  if (!can('reports.read'))
    return (
      <>
        <PageHeading
          title={t('Welcome, {0}', { '0': user.name.split(' ')[0] })}
          description={t('Your workspace is ready.')}
        />
        <Button asChild>
          <Link to="/my-work">
            {t('Open my work')}
            <ArrowRight size={16} />
          </Link>
        </Button>
        {projectId && <DashboardShortcuts />}
      </>
    );
  if (!projectId) return <ProjectRequired />;
  const s = summary.data ?? {};
  const currency = String(s.currency ?? 'PKR');
  const inventory = Object.entries(row(s.inventory)).map(([name, value]) => ({
    name: humanize(name),
    value: Number(value),
  }));
  const payments = asRows(collections.data?.rows);
  const trend = Array.from({ length: days }, (_, i) => {
    const day = new Date(Date.parse(to + 'T00:00:00Z') - (days - 1 - i) * 86400000)
      .toISOString()
      .slice(0, 10);
    return {
      label: date(day).slice(0, 6),
      amount: payments
        .filter((p) => calendarDay(new Date(String(p.paidAt))) === day)
        .reduce((acc, p) => acc.plus(String(p.amount)), new Decimal(0))
        .toNumber(),
    };
  });
  const overdueRows = asRows(ageing.data?.rows);
  const buckets = [...new Set(overdueRows.map((r) => String(r.bucket)))].sort(
    (a, b) => parseInt(a) - parseInt(b),
  );
  const ageingData = buckets.map((bucket) => ({
    label: bucket.endsWith('+')
      ? t('{count} days', { count: bucket })
      : t('Up to {count} days', { count: bucket }),
    amount: overdueRows
      .filter((r) => r.bucket === bucket)
      .reduce((acc, r) => acc.plus(String(r.outstanding)), new Decimal(0))
      .toNumber(),
  }));
  const cards = [
    {
      label: 'Total inventory',
      value: Number(s.totalInventory ?? 0).toLocaleString(),
      note: t('{count} properties available', {
        count: s.inventory ? String(row(s.inventory).AVAILABLE ?? 0) : '0',
      }),
      icon: Building2,
      onClick: () => navigate('/inventory'),
      tone: 'accent',
    },
    {
      label: 'Net sales value',
      value: <Money value={s.netSales} currency={currency} />,
      note: t('{count} confirmed bookings', { count: s.confirmedBookings ?? 0 }),
      icon: ChartNoAxesCombined,
      onClick: () => setDrilldown('booked'),
      tone: 'violet',
    },
    {
      label: 'Verified payments',
      value: <Money value={s.verifiedCollections} currency={currency} />,
      note: 'Cleared payments · all time',
      icon: Wallet,
      onClick: () => setDrilldown('collections'),
      tone: 'green',
    },
    {
      label: 'Pending receivables',
      value: <Money value={s.outstanding} currency={currency} />,
      note: t('{amount} overdue', { amount: moneyWithWords(s.overdue, currency) }),
      icon: CircleDollarSign,
      onClick: () => setDrilldown('receivables'),
      tone: 'amber',
    },
    ...(expenseTotals.data
      ? [
          {
            label: 'Expenses today',
            value: <Money value={expenseTotals.data.summary.today} currency={currency} />,
            note: t('View project expenses'),
            icon: Wallet,
            onClick: () => navigate('/expenses' + queryString({ from: to, to })),
            tone: 'accent',
          },
        ]
      : []),
  ];
  return (
    <div className="dashboard-page">
      <div className="dashboard-heading">
        <BrandLogo variant="symbol" className="dashboard-emblem" decorative />
        <PageHeading
          eyebrow={t('{0} / MANAGEMENT OVERVIEW', { '0': projectName })}
          title={t('Project overview')}
          description={t('Hello, {name}. Here is your project summary.', {
            name: user.name.split(' ')[0],
          })}
          actions={
            <>
              <Button
                variant="secondary"
                size="icon"
                aria-label={t('Refresh dashboard')}
                onClick={() =>
                  void Promise.all([
                    summary.refetch(),
                    collections.refetch(),
                    ageing.refetch(),
                    bookings.refetch(),
                  ])
                }
              >
                <RefreshCw size={16} />
              </Button>
              <Button variant="secondary" asChild>
                <Link to="/reports">
                  <ArrowUpRight size={16} />
                  {t('View reports')}
                </Link>
              </Button>
            </>
          }
        />
      </div>
      <DashboardShortcuts />
      <div className="dashboard-context">
        <div>
          <span className="live-dot" />
          <span>{t('Property availability')}</span>
          <span className="context-divider" />
          <span>{date(new Date().toISOString())}</span>
        </div>
        <div className="input-icon phase-input">
          <Building2 size={14} />
          <input
            value={phase}
            onChange={(e) => setPhase(e.target.value)}
            placeholder={t('All phases')}
            aria-label={t('Filter dashboard by phase')}
          />
        </div>
      </div>
      {summary.isError ? (
        <ErrorState error={summary.error} retry={() => void summary.refetch()} />
      ) : (
        <>
          <div className="kpi-grid">
            {cards.map((card) => (
              <button
                className="kpi-card"
                key={t(card.label)}
                onClick={card.onClick}
                data-tone={card.tone}
              >
                <div className="kpi-top">
                  <span>{t(card.label)}</span>
                  <span className={'kpi-icon ' + card.tone}>
                    <card.icon size={18} />
                  </span>
                </div>
                {summary.isLoading ? (
                  <span className="skeleton kpi-skeleton" />
                ) : (
                  <div className="kpi-value-block">
                    <strong>{card.value}</strong>
                  </div>
                )}
                <div className="kpi-bottom">
                  <span>{t(card.note)}</span>
                  <ArrowUpRight size={14} />
                </div>
              </button>
            ))}
          </div>

          <div className="secondary-kpi-bar">
            <button
              type="button"
              className="secondary-kpi-chip"
              onClick={() => navigate('/inventory?status=AVAILABLE')}
            >
              <span>{t('Available Units')}:</span>
              <strong>{String(s.availableProperties ?? row(s.inventory).AVAILABLE ?? 0)}</strong>
            </button>

            <button
              type="button"
              className="secondary-kpi-chip"
              onClick={() => setDrilldown('booked')}
            >
              <span>{t('Booked Units')}:</span>
              <strong>{String(s.bookedProperties ?? row(s.inventory).BOOKED ?? 0)}</strong>
            </button>

            <button
              type="button"
              className="secondary-kpi-chip"
              onClick={() => navigate('/inventory?status=SOLD')}
            >
              <span>{t('Sold properties')}:</span>
              <strong>{String(s.soldProperties ?? row(s.inventory).SOLD ?? 0)}</strong>
            </button>

            <button
              type="button"
              className="secondary-kpi-chip secondary-kpi-chip--amount chip-alert"
              onClick={() => setDrilldown('receivables')}
            >
              <span>{t('Overdue Installments')}:</span>
              <strong className="secondary-kpi-detail">
                <span className="secondary-kpi-count">{String(s.overdueInstallments ?? 0)}</span>
                <Money value={s.overdue} currency={currency} showWords={false} />
              </strong>
            </button>

            <button
              type="button"
              className="secondary-kpi-chip secondary-kpi-chip--amount"
              onClick={() => navigate('/installments')}
            >
              <span>{t('Upcoming Obligations')}:</span>
              <strong className="secondary-kpi-detail">
                <span className="secondary-kpi-count">{String(s.upcomingInstallments ?? 0)}</span>
                <Money value={s.upcomingAmount} currency={currency} showWords={false} />
              </strong>
            </button>

            <button
              type="button"
              className="secondary-kpi-chip chip-alert"
              onClick={() => setDrilldown('defaulters')}
            >
              <span>{t('Customers with overdue payments')}:</span>
              <strong>{String(s.defaulterCount ?? 0)}</strong>
            </button>
          </div>
        </>
      )}
      <div className="dashboard-main-grid">
        <section className="panel chart-panel">
          <div className="panel-heading">
            <div>
              <h2>{t('Payments received')}</h2>
              <p>{t('Verified funds received during the selected period')}</p>
            </div>
            <Select
              aria-label={t('Payment chart period')}
              value={days}
              onChange={(value) => setDays(Number(value))}
              options={[7, 30, 90].map((value) => ({
                value: String(value),
                label: t('Last {0} days', { '0': value }),
              }))}
            />
          </div>
          <div className="chart-summary">
            <strong>
              <Money
                value={payments
                  .reduce((a, p) => a.plus(String(p.amount)), new Decimal(0))
                  .toFixed(2)}
                currency={currency}
              />
            </strong>
            <span>
              <span className="legend-dot" style={{ background: 'var(--primary)' }} />
              {t('Cleared payments')}
            </span>
          </div>
          {collections.isError ? (
            <ErrorState error={collections.error} />
          ) : collections.isLoading ? (
            <Skeleton rows={3} />
          ) : (
            <Suspense fallback={<Skeleton rows={3} />}>
              <CollectionChart data={trend} currency={currency} />
            </Suspense>
          )}
          <footer className="chart-foot">
            <span>
              <CalendarDays size={13} />
              {date(from)} — {date(to)}
            </span>
            <Link to="/reports?kind=collections">
              {t('View payments received')}
              <ArrowRight size={13} />
            </Link>
          </footer>
        </section>
        <section className="panel inventory-panel">
          <div className="panel-heading">
            <div>
              <h2>{t('Inventory mix')}</h2>
              <p>{t('Every unit, accounted for')}</p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t('Open inventory')}
              onClick={() => navigate('/inventory')}
            >
              <ArrowUpRight size={17} />
            </Button>
          </div>
          <div className="donut-wrap">
            {inventory.length ? (
              <Suspense fallback={<Skeleton rows={2} />}>
                <InventoryChart data={inventory} />
              </Suspense>
            ) : (
              <div className="empty-donut" />
            )}
            <div className="donut-center">
              <strong>{String(s.totalInventory ?? 0)}</strong>
              <span>{t('Total units')}</span>
            </div>
          </div>
          <div className="inventory-legend">
            {(inventory.length
              ? inventory
              : [
                  { name: 'Available', value: 0 },
                  { name: 'Reserved', value: 0 },
                  { name: 'Booked', value: 0 },
                  { name: 'Sold', value: 0 },
                ]
            ).map((v, i) => (
              <div key={v.name}>
                <span>
                  <i style={{ background: colors[i % colors.length] }} />
                  {t(v.name)}
                </span>
                <strong>{v.value}</strong>
              </div>
            ))}
          </div>
        </section>
      </div>
      <div className="dashboard-schedule-grid">
        {/* Interactive Installment Due Calendar */}
        <InstallmentCalendar />

        {/* Outstanding dues ageing */}
        <section className="panel ageing-panel">
          <div className="panel-heading">
            <div>
              <h2>{t('Receivables by due date')}</h2>
              <p>{t('Overdue balances by project-local due date')}</p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t('View ageing report')}
              onClick={() => navigate('/reports?kind=ageing')}
            >
              <ArrowUpRight size={17} />
            </Button>
          </div>

          <div className="ageing-metric-strip">
            <button
              type="button"
              className="ageing-metric-item"
              onClick={() => setDrilldown('receivables')}
              title={t('Click to inspect overdue accounts')}
            >
              <span>{t('Total overdue')}</span>
              <strong className="ageing-amount-danger">
                <Money value={s.overdue} currency={currency} />
              </strong>
            </button>
            <button
              type="button"
              className="ageing-metric-item"
              onClick={() => navigate('/installments')}
              title={t('View installments')}
            >
              <span>{t('Overdue installments')}</span>
              <strong>{String(s.overdueInstallments ?? 0)}</strong>
            </button>
            <button
              type="button"
              className="ageing-metric-item"
              onClick={() => setDrilldown('defaulters')}
              title={t('View customers with overdue payments')}
            >
              <span>{t('Customers with overdue payments')}</span>
              <strong className="ageing-badge-defaulter">{String(s.defaulterCount ?? 0)}</strong>
            </button>
          </div>

          {ageing.isError ? (
            <ErrorState error={ageing.error} />
          ) : ageing.isLoading ? (
            <Skeleton rows={3} />
          ) : ageingData.length === 0 ? (
            <div className="ageing-empty-box">
              <ShieldCheck size={32} className="ageing-healthy-icon" />
              <strong>{t('No overdue payments')}</strong>
              <p>{t('All customer payment obligations are on track.')}</p>
            </div>
          ) : (
            <Suspense fallback={<Skeleton rows={3} />}>
              <AgeingChart data={ageingData} currency={currency} />
            </Suspense>
          )}

          <footer className="chart-foot">
            <span>
              <Clock3 size={13} />
              {t('{count} overdue records', { count: overdueRows.length })}
            </span>
            <Link to="/reports?kind=ageing">
              {t('Explore overdue report')}
              <ArrowRight size={13} />
            </Link>
          </footer>
        </section>
      </div>

      <div className="dashboard-bottom-grid">
        <section className="panel recent-panel">
          <div className="panel-heading">
            <div>
              <h2>{t('Recent bookings')}</h2>
              <p>{t('The latest activity across your project')}</p>
            </div>
            <Link className="text-link" to="/bookings">
              {t('View all')}
              <ArrowRight size={14} />
            </Link>
          </div>
          {bookings.isError ? (
            <ErrorState error={bookings.error} />
          ) : (
            <DataTable
              data={asRows(bookings.data)}
              columns={['reference', 'total', 'status', 'createdAt']}
              controls={false}
              currency={currency}
              busy={bookings.isLoading}
              onRow={(r) => navigate('/bookings?record=' + r.id)}
              empty={
                <EmptyState
                  compact
                  title={t('Your first booking is ahead')}
                  description={t(
                    'Create a booking by choosing a customer and an available property.',
                  )}
                />
              }
            />
          )}
        </section>
        <section className="panel work-panel">
          <div className="panel-heading">
            <div>
              <h2>{t('Needs attention')}</h2>
              <p>{t('Your next decisions, in one place')}</p>
            </div>
            <ShieldCheck size={18} />
          </div>
          <Link to="/reports?kind=ageing" className="attention-item">
            <span className="attention-icon amber">
              <Clock3 size={19} />
            </span>
            <span>
              <strong>{t('Customers overdue')}</strong>
              <small>{t('Follow up with your recovery team')}</small>
            </span>
            <b>{String(s.defaulterCount ?? 0)}</b>
            <ArrowUpRight size={15} />
          </Link>
          <Link to="/installments" className="attention-item">
            <span className="attention-icon accent">
              <CalendarDays size={19} />
            </span>
            <span>
              <strong>{t('Upcoming installments')}</strong>
              <small>{t('Current unpaid obligations')}</small>
            </span>
            <b>{String(s.upcomingInstallments ?? 0)}</b>
            <ArrowUpRight size={15} />
          </Link>
          <Link className="work-link" to="/my-work">
            {t('Open my work')}
            <ArrowRight size={15} />
          </Link>
        </section>
      </div>

      {/* Property Acquisition, Expenses & Resale Profitability Engine */}
      <ProjectLandUse projectId={projectId} />
      <div className="my-4"></div>
      <PropertyDealProfitability />

      {/* Interactive Drilldown Modal */}
      {drilldown && (
        <Modal
          open
          onOpenChange={(v) => !v && setDrilldown(null)}
          title={
            drilldown === 'booked'
              ? t('Confirmed Bookings Breakdown')
              : drilldown === 'receivables'
                ? t('Total Receivables')
                : drilldown === 'collections'
                  ? t('Verified Payments')
                  : t('Customers with Overdue Payments')
          }
          description={t('Real-time drilldown from project ledger records')}
          wide
        >
          {drilldownQuery.isLoading ? (
            <Skeleton rows={5} />
          ) : drilldownQuery.isError ? (
            <ErrorState error={drilldownQuery.error} />
          ) : (
            <div style={{ maxHeight: '60vh', overflowY: 'auto' }}>
              <DataTable
                data={asRows(drilldownQuery.data)}
                columns={
                  drilldown === 'booked'
                    ? ['reference', 'customer', 'unit', 'total', 'paid', 'status', 'createdAt']
                    : drilldown === 'receivables'
                      ? [
                          'reference',
                          'customerName',
                          'customerPhone',
                          'unitNumber',
                          'amount',
                          'paid',
                          'outstanding',
                          'overdue',
                        ]
                      : drilldown === 'collections'
                        ? ['booking', 'amount', 'method', 'paidAt', 'status']
                        : [
                            'reference',
                            'customerName',
                            'customerPhone',
                            'propertyNumber',
                            'overdueAmount',
                            'overdueInstallmentsCount',
                            'daysOverdue',
                            'collectionStatus',
                          ]
                }
                controls={false}
                currency={currency}
                onRow={(r) => {
                  const targetId = r.bookingId || r.id;
                  if (targetId) {
                    setDrilldown(null);
                    navigate(`/bookings?record=${targetId}`);
                  }
                }}
              />
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
