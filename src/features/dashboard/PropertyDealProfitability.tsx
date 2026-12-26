import { Money } from '../../components/Money';
import { SellingExpenses, type SellingExpenseItem } from '../../components/SellingExpenses';
import { t, useLocale } from '../../lib/i18n';
import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  TrendingUp,
  Receipt,
  ArrowRight,
  Search,
  CheckCircle2,
  Clock,
  Layers,
  Eye,
  FileSpreadsheet,
  RefreshCw,
  Coins,
  Sparkles,
  ArrowUpRight,
} from 'lucide-react';
import { api } from '../../lib/api';
import { usePreferences } from '../../stores/preferences';
import { date, moneyWithWords } from '../../lib/format';
import {
  Button,
  SideSheet,
  Skeleton,
  EmptyState,
  ErrorState,
  SheetActions,
  Badge,
} from '../../components/ui';
import './deal-profitability.css';

interface DealExpenseItem {
  id: string;
  category: string;
  description: string;
  amount: string;
}

interface DealItem {
  id: string;
  reference: string;
  fileReference?: string;
  title: string;
  location?: string;
  purchaseDate: string;
  status: string;
  voucherId?: string;
  voucherRef?: string;
  seller: {
    id?: string;
    name: string;
    phone?: string;
  };
  buyPrice: string;
  expenses: {
    taxes: string;
    legalFees: string;
    brokerage: string;
    otherCosts: string;
    total: string;
    items?: DealExpenseItem[];
  };
  totalCost: string;
  totalDealCost?: string;
  sellingBrokerage?: string;
  sellingExpenses?: { total: string; items: SellingExpenseItem[] };
  unit?: {
    id: string;
    number: string;
    type?: string;
    status: string;
    listPrice?: string;
  };
  buyer?: {
    id?: string;
    name: string;
    phone?: string;
    bookingId?: string;
    bookingRef?: string;
  };
  salePrice?: string | null;
  collected: string;
  netProfit?: string | null;
  profitMarginPercent?: string | null;
  dealStatus: 'SOLD' | 'BOOKED' | 'AVAILABLE' | 'UNLISTED' | 'DRAFT';
}

interface DealProfitabilityResponse {
  currency: string;
  summary: {
    totalAcquisitions: number;
    soldCount: number;
    availableCount: number;
    totalBuyPrice: string;
    totalExpenses: string;
    totalInvestedCost: string;
    totalSalesRevenue: string;
    totalRealizedProfit: string;
    averageMarginPercent: string;
  };
  deals: DealItem[];
}

export function PropertyDealProfitability() {
  useLocale();
  const projectId = usePreferences((s) => s.projectId);
  const preferredCurrency = usePreferences((s) => s.currency) || 'PKR';
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<'ALL' | 'SOLD' | 'AVAILABLE' | 'UNLISTED' | 'DRAFT'>(
    'ALL',
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [inspectDeal, setInspectDeal] = useState<DealItem | null>(null);

  const { data, isLoading, isError, error, refetch, isFetching } =
    useQuery<DealProfitabilityResponse>({
      queryKey: ['deal-profitability', projectId],
      enabled: !!projectId,
      queryFn: ({ signal }) =>
        api<DealProfitabilityResponse>(`/projects/${projectId}/deal-profitability`, { signal }),
    });

  const currency = data?.currency || preferredCurrency;
  const deals = useMemo(() => data?.deals ?? [], [data?.deals]);
  const summary = data?.summary ?? {
    totalAcquisitions: 0,
    soldCount: 0,
    availableCount: 0,
    totalBuyPrice: '0.00',
    totalExpenses: '0.00',
    totalInvestedCost: '0.00',
    totalSalesRevenue: '0.00',
    totalRealizedProfit: '0.00',
    averageMarginPercent: '0.0',
  };

  const filteredDeals = useMemo(() => {
    return deals.filter((d) => {
      // Tab filter
      if (activeTab === 'SOLD' && d.dealStatus !== 'SOLD' && d.dealStatus !== 'BOOKED')
        return false;
      if (activeTab === 'AVAILABLE' && d.dealStatus !== 'AVAILABLE') return false;
      if (activeTab === 'DRAFT' && d.status !== 'DRAFT') return false;

      // Text search
      if (!searchTerm.trim()) return true;
      const q = searchTerm.toLowerCase();
      return (
        d.title?.toLowerCase().includes(q) ||
        d.reference?.toLowerCase().includes(q) ||
        d.location?.toLowerCase().includes(q) ||
        d.unit?.number?.toLowerCase().includes(q) ||
        d.seller?.name?.toLowerCase().includes(q) ||
        d.buyer?.name?.toLowerCase().includes(q)
      );
    });
  }, [deals, activeTab, searchTerm]);

  return (
    <div className="deal-profitability-panel">
      {/* Panel Top Header */}
      <div className="deal-profitability-header">
        <div className="deal-header-title-box">
          <div className="deal-header-icon">
            <Coins size={22} />
          </div>
          <div>
            <h2>{t('Property Profit & Loss')}</h2>
            <p>
              {t('See what you paid, what you spent, what you sold for and the profit earned.')}
            </p>
          </div>
        </div>

        <div className="deal-header-actions">
          <Button
            variant="ghost"
            size="small"
            onClick={() => refetch()}
            disabled={isFetching}
            title={t('Refresh property figures')}
          >
            <RefreshCw size={14} className={isFetching ? 'animate-spin' : ''} />
            <span>{t('Refresh')}</span>
          </Button>

          <Button
            variant="secondary"
            size="small"
            onClick={() => navigate('/reports?kind=deal-profitability')}
          >
            <FileSpreadsheet size={14} />
            <span>{t('Profit & Loss Report')}</span>
          </Button>

          <Button variant="primary" size="small" onClick={() => navigate('/property-lifecycle')}>
            <Building2 size={14} />
            <span>{t('Manage properties')}</span>
          </Button>
        </div>
      </div>

      {/* 4 Top KPI Summary Cards */}
      <div className="deal-kpi-grid">
        <div className="deal-kpi-card" title={t('Purchase price plus property expenses')}>
          <div className="deal-kpi-label">
            <span>{t('Total Cost')}</span>
            <Building2 size={15} color="var(--primary)" />
          </div>
          <div className="deal-kpi-val">
            <Money value={summary.totalInvestedCost} currency={currency} />
          </div>
          <div className="deal-kpi-sub">
            <span>
              {t('Purchase amount')}:
              <strong>
                <Money value={summary.totalBuyPrice} currency={currency} />
              </strong>
            </span>
          </div>
        </div>

        <div className="deal-kpi-card">
          <div className="deal-kpi-label">
            <span>{t('Property expenses')}</span>
            <Receipt size={15} color="var(--warning)" />
          </div>
          <div className="deal-kpi-val" style={{ color: 'var(--warning)' }}>
            +<Money value={summary.totalExpenses} currency={currency} />
          </div>
          <div className="deal-kpi-sub">
            <span>{t('Taxes, registry fees, commission and property work')}</span>
          </div>
        </div>

        <div className="deal-kpi-card">
          <div className="deal-kpi-label">
            <span>{t('Total Sales')}</span>
            <TrendingUp size={15} color="var(--primary)" />
          </div>
          <div className="deal-kpi-val" style={{ color: 'var(--primary)' }}>
            <Money value={summary.totalSalesRevenue} currency={currency} />
          </div>
          <div className="deal-kpi-sub">
            <span>
              {t('{sold} of {total} properties sold', {
                sold: summary.soldCount,
                total: summary.totalAcquisitions,
              })}
            </span>
          </div>
        </div>

        <div className="deal-kpi-card">
          <div className="deal-kpi-label">
            <span>{t('Net Profit / Loss')}</span>
            <Sparkles size={15} color="var(--success)" />
          </div>
          <div className="deal-kpi-val profit-accent">
            <Money value={summary.totalRealizedProfit} currency={currency} />
          </div>
          <div className="deal-kpi-sub">{t('After full buyer payment')}</div>
          <div className="deal-kpi-sub">
            <span className="deal-margin-badge">
              {t('{value}% profit on cost', { value: summary.averageMarginPercent })}
            </span>
            <span style={{ fontSize: '10px' }}>
              {t('{count} available', { count: summary.availableCount })}
            </span>
          </div>
        </div>
      </div>

      {/* Table Controls (Filter Tabs & Search) */}
      <div className="deal-table-controls">
        <div className="deal-filter-tabs">
          <button
            type="button"
            className={`deal-tab-btn ${activeTab === 'ALL' ? 'active' : ''}`}
            onClick={() => setActiveTab('ALL')}
          >
            {t('All properties')} ({deals.length})
          </button>
          <button
            type="button"
            className={`deal-tab-btn ${activeTab === 'SOLD' ? 'active' : ''}`}
            onClick={() => setActiveTab('SOLD')}
          >
            {t('Sold / booked')} (
            {deals.filter((deal) => ['SOLD', 'BOOKED'].includes(deal.dealStatus)).length})
          </button>
          <button
            type="button"
            className={`deal-tab-btn ${activeTab === 'AVAILABLE' ? 'active' : ''}`}
            onClick={() => setActiveTab('AVAILABLE')}
          >
            {t('Available for sale')} ({summary.availableCount})
          </button>
          <button
            type="button"
            className={`deal-tab-btn ${activeTab === 'DRAFT' ? 'active' : ''}`}
            onClick={() => setActiveTab('DRAFT')}
          >
            {t('Purchase drafts')}
          </button>
        </div>

        <div className="deal-search-box">
          <Search size={14} color="var(--muted)" />
          <input
            type="text"
            placeholder={t('Search property, seller (purchase) or buyer')}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      {/* Main Deals Table */}
      {isLoading ? (
        <div style={{ padding: '24px' }}>
          <Skeleton rows={5} />
        </div>
      ) : isError ? (
        <div style={{ padding: '24px' }}>
          <ErrorState error={error} />
        </div>
      ) : filteredDeals.length === 0 ? (
        <div style={{ padding: '36px 20px' }}>
          <EmptyState
            compact
            title="No property deals found"
            description={t(
              'Add a property purchase to see its purchase price, expenses, sale amount and profit here.',
            )}
          />
        </div>
      ) : (
        <div className="deal-table-scroll">
          <table className="deal-table">
            <thead>
              <tr>
                <th>{t('Property')}</th>
                <th>{t('Seller (purchase)')}</th>
                <th>{t('Purchase price')}</th>
                <th>{t('Property expenses')}</th>
                <th>{t('Total Cost')}</th>
                <th>{t('Buyer')}</th>
                <th>{t('Sale amount')}</th>
                <th>{t('Net Profit / Loss')}</th>
                <th>{t('Status')}</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredDeals.map((deal) => {
                const totalExpNum = Number(deal.expenses?.total ?? 0);
                const hasProfit = deal.netProfit && Number(deal.netProfit) >= 0;

                return (
                  <tr key={deal.id}>
                    {/* Property / Unit */}
                    <td>
                      <div className="deal-property-stack">
                        <span className="deal-property-title">{deal.title}</span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          {deal.unit ? (
                            <span className="deal-unit-tag">
                              <Building2 size={11} /> Unit {deal.unit.number}
                            </span>
                          ) : null}
                          {deal.location ? (
                            <span style={{ fontSize: '11px', color: 'var(--muted)' }}>
                              {deal.location}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </td>

                    {/* Seller */}
                    <td>
                      <div className="deal-party-stack">
                        <span className="deal-party-name">
                          {deal.seller?.name || 'Direct Seller (purchase)'}
                        </span>
                        {deal.seller?.phone ? (
                          <span style={{ fontSize: '11px', color: 'var(--muted)' }}>
                            {deal.seller.phone}
                          </span>
                        ) : null}
                      </div>
                    </td>

                    {/* Buy Price */}
                    <td>
                      <div style={{ fontWeight: 650, color: 'var(--text)' }}>
                        <Money value={deal.buyPrice} currency={currency} />
                      </div>
                      <span style={{ fontSize: '10.5px', color: 'var(--muted)' }}>
                        {date(deal.purchaseDate)}
                      </span>
                    </td>

                    {/* Incurred Expenses */}
                    <td>
                      {totalExpNum > 0 ? (
                        <button
                          type="button"
                          className="deal-expenses-pill"
                          onClick={() => setInspectDeal(deal)}
                          title={t('View property expenses')}
                        >
                          <Receipt size={12} />
                          +<Money value={deal.expenses.total} currency={currency} />
                        </button>
                      ) : (
                        <span style={{ fontSize: '11px', color: 'var(--muted)' }}>
                          {t('No expenses')}
                        </span>
                      )}
                    </td>

                    {/* Total Invested Cost */}
                    <td>
                      <div style={{ fontWeight: 700, color: 'var(--text)' }}>
                        <Money value={deal.totalCost} currency={currency} />
                      </div>
                      <span style={{ fontSize: '10px', color: 'var(--muted)' }}>
                        {t('Purchase + expenses')}
                      </span>
                    </td>

                    {/* Buyer (Resale) */}
                    <td>
                      {deal.buyer ? (
                        <div className="deal-party-stack">
                          <span className="deal-party-name" style={{ color: 'var(--primary)' }}>
                            {deal.buyer.name}
                          </span>
                          {deal.buyer.bookingRef ? (
                            <span style={{ fontSize: '10.5px', color: 'var(--muted)' }}>
                              Ref: {deal.buyer.bookingRef}
                            </span>
                          ) : null}
                        </div>
                      ) : (
                        <span className="deal-unsold-tag">
                          <Clock size={11} /> {t('Not sold yet')}
                        </span>
                      )}
                    </td>

                    {/* Sale Price */}
                    <td>
                      {deal.salePrice ? (
                        <div>
                          <div style={{ fontWeight: 700, color: 'var(--primary)' }}>
                            <Money value={deal.salePrice} currency={currency} />
                          </div>
                          <span style={{ fontSize: '10px', color: 'var(--muted)' }}>
                            {t('Received')}: <Money value={deal.collected} currency={currency} />
                          </span>
                        </div>
                      ) : (
                        <span style={{ fontSize: '11px', color: 'var(--muted)' }}>
                          {deal.unit?.listPrice
                            ? `List: ${moneyWithWords(deal.unit.listPrice, currency)}`
                            : '—'}
                        </span>
                      )}
                    </td>

                    {/* Net Profit & Margin */}
                    <td>
                      {deal.netProfit ? (
                        <div>
                          <div className={hasProfit ? 'profit-text-green' : 'profit-text-red'}>
                            {hasProfit ? '+' : ''}
                            <Money value={deal.netProfit} currency={currency} />
                          </div>
                          {deal.profitMarginPercent ? (
                            <span
                              className="deal-margin-badge"
                              style={{
                                background: hasProfit ? '#ecfdf5' : 'var(--badge-red-bg)',
                                color: hasProfit ? '#047857' : 'var(--danger)',
                                borderColor: hasProfit ? '#a7f3d0' : '#fecaca',
                              }}
                            >
                              {hasProfit ? '+' : ''}
                              {String(deal.profitMarginPercent).replace(/%$/, '')}%{' '}
                              {t('profit on cost')}
                            </span>
                          ) : null}
                        </div>
                      ) : (
                        <span
                          style={{ fontSize: '11px', color: 'var(--muted)', fontStyle: 'italic' }}
                        >
                          {deal.salePrice
                            ? t('Full payment pending')
                            : deal.buyer
                              ? t('Booking not confirmed')
                              : t('Not sold yet')}
                        </span>
                      )}
                    </td>

                    {/* Deal State Badge */}
                    <td>
                      {deal.unit ? (
                        <Badge value={deal.unit.status} />
                      ) : deal.dealStatus === 'SOLD' ? (
                        <span className="deal-state-badge sold">
                          <CheckCircle2 size={11} /> Sold
                        </span>
                      ) : deal.dealStatus === 'BOOKED' ? (
                        <span className="deal-state-badge booked">
                          <CheckCircle2 size={11} /> Booked
                        </span>
                      ) : deal.dealStatus === 'AVAILABLE' ? (
                        <span className="deal-state-badge available">
                          <Layers size={11} /> Available
                        </span>
                      ) : deal.dealStatus === 'UNLISTED' ? (
                        <span className="deal-state-badge draft">Ready to list</span>
                      ) : (
                        <span className="deal-state-badge draft">
                          <Clock size={11} /> Draft
                        </span>
                      )}
                    </td>

                    {/* Actions */}
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: '6px' }}>
                        <Button
                          variant="secondary"
                          size="small"
                          onClick={() => setInspectDeal(deal)}
                          title={t('View purchase, expenses and profit')}
                        >
                          <Eye size={13} />
                          <span>{t('Details')}</span>
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Deal P&L & Expense Breakdown Modal */}
      {inspectDeal && (
        <SideSheet
          size="extra-wide"
          open
          onOpenChange={(v) => !v && setInspectDeal(null)}
          title={t('Property cost & profit') + ' ? ' + inspectDeal.title}
          description={`Purchase ref ${inspectDeal.reference} — Purchase, expenses and sale details`}
        >
          <div className="deal-modal-body">
            {/* 3-Stage Lifecycle Strip */}
            <div className="deal-lifecycle-strip">
              {/* Step 1: Seller Acquisition */}
              <div className="deal-stage-card">
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span
                    className="deal-stage-badge"
                    style={{ background: 'var(--badge-blue-bg)', color: 'var(--primary)' }}
                  >
                    {t('1. Property purchase')}
                  </span>
                </div>
                <div style={{ fontWeight: 700, fontSize: '15px', color: 'var(--text)' }}>
                  <Money value={inspectDeal.buyPrice} currency={currency} />
                </div>
                <div style={{ fontSize: '11.5px', color: 'var(--muted)' }}>
                  Seller (purchase): <strong>{inspectDeal.seller?.name || '—'}</strong>
                  {inspectDeal.seller?.phone ? ` (${inspectDeal.seller.phone})` : ''}
                </div>
                <div style={{ fontSize: '10.5px', color: 'var(--muted)' }}>
                  Date: {date(inspectDeal.purchaseDate)}
                </div>
              </div>

              <ArrowRight size={18} color="var(--muted)" />

              {/* Step 2: Renovation & Expenses */}
              <div className="deal-stage-card">
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span
                    className="deal-stage-badge"
                    style={{ background: 'var(--badge-amber-bg)', color: 'var(--warning)' }}
                  >
                    {t('2. Property expenses')}
                  </span>
                </div>
                <div style={{ fontWeight: 700, fontSize: '15px', color: 'var(--warning)' }}>
                  +<Money value={inspectDeal.expenses.total} currency={currency} />
                </div>
                <div style={{ fontSize: '11.5px', color: 'var(--muted)' }}>
                  {t('Total Cost')}:
                  <strong>
                    <Money value={inspectDeal.totalCost} currency={currency} />
                  </strong>
                </div>
                <div style={{ fontSize: '10.5px', color: 'var(--muted)' }}>
                  Taxes, legal, renovation & commission
                </div>
              </div>

              <ArrowRight size={18} color="var(--muted)" />

              {/* Step 3: Resale to Buyer */}
              <div className="deal-stage-card">
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span
                    className="deal-stage-badge"
                    style={{
                      background: inspectDeal.buyer ? 'var(--badge-green-bg)' : 'var(--subtle)',
                      color: inspectDeal.buyer ? 'var(--success)' : 'var(--muted)',
                    }}
                  >
                    {t('3. Property sale')}
                  </span>
                </div>
                <div
                  style={{
                    fontWeight: 700,
                    fontSize: '15px',
                    color: inspectDeal.salePrice ? 'var(--success)' : 'var(--muted)',
                  }}
                >
                  {inspectDeal.salePrice ? (
                    <Money value={inspectDeal.salePrice} currency={currency} />
                  ) : (
                    'Unsold'
                  )}
                </div>
                <div style={{ fontSize: '11.5px', color: 'var(--muted)' }}>
                  {inspectDeal.buyer ? (
                    <>
                      Buyer: <strong>{inspectDeal.buyer.name}</strong>
                      {inspectDeal.buyer.phone ? ` (${inspectDeal.buyer.phone})` : ''}
                    </>
                  ) : (
                    <span>
                      {inspectDeal.dealStatus === 'AVAILABLE'
                        ? t('Available for booking at demand price')
                        : t('Not sold yet')}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Expenses Detail Box */}
            <div className="deal-waterfall-box">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: '10px',
                }}
              >
                <h4 style={{ margin: 0, fontSize: '13px', fontWeight: 700, color: 'var(--text)' }}>
                  {t('Property expense details')}
                </h4>
                <span style={{ fontSize: '11px', color: 'var(--muted)' }}>
                  Total: <Money value={inspectDeal.expenses.total} currency={currency} />
                </span>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(4, 1fr)',
                  gap: '10px',
                  marginBottom: '14px',
                }}
              >
                <div
                  style={{
                    padding: '8px 12px',
                    background: 'var(--subtle)',
                    borderRadius: '8px',
                    border: '1px solid var(--border)',
                  }}
                >
                  <div
                    style={{
                      fontSize: '10.5px',
                      color: 'var(--muted)',
                      textTransform: 'uppercase',
                    }}
                  >
                    {t('Government taxes')}
                  </div>
                  <div style={{ fontWeight: 650, fontSize: '13px' }}>
                    <Money value={inspectDeal.expenses.taxes} currency={currency} />
                  </div>
                </div>

                <div
                  style={{
                    padding: '8px 12px',
                    background: 'var(--subtle)',
                    borderRadius: '8px',
                    border: '1px solid var(--border)',
                  }}
                >
                  <div
                    style={{
                      fontSize: '10.5px',
                      color: 'var(--muted)',
                      textTransform: 'uppercase',
                    }}
                  >
                    {t('Legal & registry fees')}
                  </div>
                  <div style={{ fontWeight: 650, fontSize: '13px' }}>
                    <Money value={inspectDeal.expenses.legalFees} currency={currency} />
                  </div>
                </div>

                <div
                  style={{
                    padding: '8px 12px',
                    background: 'var(--subtle)',
                    borderRadius: '8px',
                    border: '1px solid var(--border)',
                  }}
                >
                  <div
                    style={{
                      fontSize: '10.5px',
                      color: 'var(--muted)',
                      textTransform: 'uppercase',
                    }}
                  >
                    {t('Dealer commission')}
                  </div>
                  <div style={{ fontWeight: 650, fontSize: '13px' }}>
                    <Money value={inspectDeal.expenses.brokerage} currency={currency} />
                  </div>
                </div>

                <div
                  style={{
                    padding: '8px 12px',
                    background: 'var(--subtle)',
                    borderRadius: '8px',
                    border: '1px solid var(--border)',
                  }}
                >
                  <div
                    style={{
                      fontSize: '10.5px',
                      color: 'var(--muted)',
                      textTransform: 'uppercase',
                    }}
                  >
                    {t('Property work & other costs')}
                  </div>
                  <div style={{ fontWeight: 650, fontSize: '13px' }}>
                    <Money value={inspectDeal.expenses.otherCosts} currency={currency} />
                  </div>
                </div>
              </div>

              {/* Itemized expenses if present */}
              {inspectDeal.expenses.items && inspectDeal.expenses.items.length > 0 && (
                <div style={{ marginTop: '10px' }}>
                  <div
                    style={{
                      fontSize: '11.5px',
                      fontWeight: 600,
                      color: 'var(--text)',
                      marginBottom: '6px',
                    }}
                  >
                    Itemized Contractor / Material Invoices:
                  </div>
                  <table style={{ width: '100%', fontSize: '11.5px', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr
                        style={{
                          background: 'var(--subtle)',
                          textAlign: 'left',
                          color: 'var(--muted)',
                        }}
                      >
                        <th style={{ padding: '6px 10px' }}>Category</th>
                        <th style={{ padding: '6px 10px' }}>Description / Supplier</th>
                        <th style={{ padding: '6px 10px', textAlign: 'right' }}>Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {inspectDeal.expenses.items.map((item) => (
                        <tr key={item.id} style={{ borderBottom: '1px solid var(--border)' }}>
                          <td style={{ padding: '6px 10px', fontWeight: 600 }}>{item.category}</td>
                          <td style={{ padding: '6px 10px' }}>{item.description || '—'}</td>
                          <td style={{ padding: '6px 10px', textAlign: 'right', fontWeight: 650 }}>
                            <Money value={item.amount} currency={currency} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* P&L Statement Waterfall */}
            <SellingExpenses
              items={inspectDeal.sellingExpenses?.items ?? []}
              total={inspectDeal.sellingExpenses?.total ?? '0'}
              currency={currency}
            />
            <div className="deal-pnl-summary-box">
              <h4
                style={{
                  margin: '0 0 12px',
                  fontSize: '13px',
                  fontWeight: 700,
                  color: 'var(--text)',
                }}
              >
                {t('Profit & Loss Summary')}
              </h4>

              <div className="deal-pnl-row">
                <span>{t('Purchase price')}</span>
                <strong>
                  <Money value={inspectDeal.buyPrice} currency={currency} />
                </strong>
              </div>

              <div className="deal-pnl-row">
                <span>{t('Property expenses')}</span>
                <strong style={{ color: 'var(--warning)' }}>
                  +<Money value={inspectDeal.expenses.total} currency={currency} />
                </strong>
              </div>

              <div className="deal-pnl-row total-invested">
                <span>{t('Total Cost')}</span>
                <strong>
                  <Money value={inspectDeal.totalCost} currency={currency} />
                </strong>
              </div>

              {Number(inspectDeal.sellingBrokerage ?? 0) > 0 && (
                <div className="deal-pnl-row">
                  <span>{t('Sales dealer commission')}</span>
                  <strong>
                    +<Money value={inspectDeal.sellingBrokerage} currency={currency} />
                  </strong>
                </div>
              )}

              {Number(inspectDeal.sellingExpenses?.total ?? 0) > 0 && (
                <div className="deal-pnl-row">
                  <span>{t('Selling expenses')}</span>
                  <strong>
                    +<Money value={inspectDeal.sellingExpenses?.total} currency={currency} />
                  </strong>
                </div>
              )}

              {Number(inspectDeal.totalDealCost ?? 0) > Number(inspectDeal.totalCost) && (
                <div className="deal-pnl-row">
                  <span>{t('Total deal cost')}</span>
                  <strong>
                    <Money value={inspectDeal.totalDealCost} currency={currency} />
                  </strong>
                </div>
              )}

              <div className="deal-pnl-row" style={{ marginTop: '8px' }}>
                <span>3. Sale Price</span>
                <strong style={{ color: 'var(--primary)' }}>
                  {inspectDeal.salePrice ? (
                    <Money value={inspectDeal.salePrice} currency={currency} />
                  ) : (
                    t('Not sold yet')
                  )}
                </strong>
              </div>

              <div className="deal-pnl-row net-profit">
                <span>{t('Net Profit / Loss')} <small>({t('After full buyer payment')})</small></span>
                <strong
                  className={
                    Number(inspectDeal.netProfit ?? 0) >= 0
                      ? 'profit-text-green'
                      : 'profit-text-red'
                  }
                >
                  {inspectDeal.netProfit
                    ? `${Number(inspectDeal.netProfit) >= 0 ? '+' : ''}${moneyWithWords(inspectDeal.netProfit, currency)}`
                    : inspectDeal.salePrice
                      ? t('Full payment pending')
                      : 'Pending Resale'}
                </strong>
              </div>

              <div className="deal-pnl-row" style={{ borderBottom: 'none', paddingTop: '6px' }}>
                <span>{t('Profit as a percentage of cost')}</span>
                <strong className="deal-margin-badge">
                  {inspectDeal.profitMarginPercent
                    ? String(inspectDeal.profitMarginPercent).replace(/%$/, '') + '%'
                    : inspectDeal.salePrice
                      ? 'Pending recovery'
                      : 'Pending Resale'}
                </strong>
              </div>
            </div>

            {/* Action Bar */}
            <SheetActions>
              <div className="dialog-actions">
                {inspectDeal.buyer?.bookingId && (
                  <Button
                    variant="secondary"
                    size="small"
                    onClick={() => {
                      navigate(`/bookings?record=${inspectDeal.buyer!.bookingId}`);
                      setInspectDeal(null);
                    }}
                  >
                    <ArrowUpRight size={13} />
                    <span>View Buyer Booking</span>
                  </Button>
                )}

                <Button
                  variant="primary"
                  size="small"
                  onClick={() => {
                    navigate('/property-lifecycle');
                    setInspectDeal(null);
                  }}
                >
                  <Eye size={13} />
                  <span>View Property Management</span>
                </Button>
              </div>
            </SheetActions>
          </div>
        </SideSheet>
      )}
    </div>
  );
}
