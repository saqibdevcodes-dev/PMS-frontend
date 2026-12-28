import { t, localeCode } from './i18n';
import { fieldLabels } from './form-guidance';
import { permissionLabel } from './permission-label';
import Decimal from 'decimal.js';
import { pakistanAmount } from './pakistan-number';
export { pakistanAmount };
import { usePreferences } from '../stores/preferences';
export function humanize(value: string) {
  if (['EQUITY', 'equity'].includes(value)) return t('Owners’ capital');
  if (['LIABILITY', 'liabilities', 'liability'].includes(value)) return t('Money owed');
  if (['SELLER', 'Seller', 'seller'].includes(value)) return t('Seller (purchase)');
  if (value === 'FULL_PAYMENT') return t('Full Payment');
  if (value === 'INSTALLMENTS') return t('Installment Plan');
  if (value === 'CONTRIBUTION') return t('Capital investment');
  if (value === 'OPERATING') return t('Running expense');
  if (value === 'CAPITALIZED') return t('Capitalized expense');
  if (value === 'createdAt') return t('Creation Time');
  if (value === 'APPROVED') return t('Ready');
  if (value === 'RESERVED') return t('Unavailable');
  if (/^[a-z_]+\.[a-z_.]+$/.test(value)) return permissionLabel(value);
  if (fieldLabels[value] && !['name', 'type', 'amount', 'code'].includes(value))
    return t(fieldLabels[value]);
  return t(
    value
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/[-_]/g, ' ')
      .replace(/\bId\b/g, 'ID')
      .toLowerCase()
      .replace(/^./, (s) => s.toUpperCase()),
  );
}
export function installmentLabel(value: unknown) {
  return t(value === 'Down payment' ? 'Advance payment' : String(value ?? ''));
}
export function money(
  value: unknown,
  currency = usePreferences.getState().currency,
  compact = false,
) {
  try {
    const n = new Decimal(String(value ?? 0));
    if (!n.isFinite()) return '—';
    if (compact && n.abs().gte(100000)) return `${currency} ${pakistanAmount(n)}`;
    const [whole, cents] = n.toFixed(2).split('.');
    return `${currency} ${whole!.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${cents}`;
  } catch {
    return '—';
  }
}
export function amountInWords(value: unknown, currency = usePreferences.getState().currency) {
  if (value == null || String(value).trim() === '') return '';
  const words = pakistanAmount(value);
  return words ? [words, currency].filter(Boolean).join(' ') : '';
}

/** Plain-text monetary labels, validation messages, and chart tooltips. */
export function moneyWithWords(
  value: unknown,
  currency = usePreferences.getState().currency,
  compact = false,
) {
  const formatted = money(value, currency, compact);
  const words = amountInWords(value ?? 0, currency);
  return words && !compact ? `${formatted} (${words})` : formatted;
}
export function date(value: unknown) {
  if (!value) return '—';
  const d = new Date(String(value));
  return Number.isNaN(d.getTime())
    ? '—'
    : new Intl.DateTimeFormat(localeCode(), {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        timeZone: /^\d{4}-\d{2}-\d{2}$/.test(String(value))
          ? 'UTC'
          : usePreferences.getState().timezone,
      }).format(d);
}
export function calendarDay(value: Date, timezone = usePreferences.getState().timezone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(value);
  return ['year', 'month', 'day']
    .map((name) => parts.find((p) => p.type === name)!.value)
    .join('-');
}
export const shortId = (id: unknown) => (typeof id === 'string' ? t('Selected record') : '—');
export function bookingIdentity(record: Record<string, unknown>) {
  const reference = String(record.bookingReference || record.reference || '');
  if (
    !reference ||
    !(
      /^BKG-/i.test(reference) ||
      record.bookingReference ||
      (record.customer && record.unit) ||
      (record.customerName && (record.propertyNumber || record.unitNumber))
    )
  )
    return null;
  const unit =
    record.unit && typeof record.unit === 'object' ? (record.unit as Record<string, unknown>) : {};
  const customer =
    record.customer && typeof record.customer === 'object'
      ? (record.customer as Record<string, unknown>)
      : {};
  const property = String(unit.number ?? record.propertyNumber ?? record.unitNumber ?? '').trim();
  const customerName = String(customer.name ?? record.customerName ?? '').trim();
  const title = [property, customerName].filter(Boolean).join(' — ');
  return { title: title || reference, reference };
}
export function purchaseIdentity(record: Record<string, unknown>) {
  const reference = String(record.reference ?? '');
  if (
    !reference ||
    (!/^PUR-/i.test(reference) &&
      !(record.title && (record.vendor || record.vendorId || record.purchaseDate)))
  )
    return null;
  const unit =
    record.unit && typeof record.unit === 'object' ? (record.unit as Record<string, unknown>) : {};
  const vendor =
    record.vendor && typeof record.vendor === 'object'
      ? (record.vendor as Record<string, unknown>)
      : {};
  const property = String(record.title ?? unit.number ?? '').trim();
  const seller = String(vendor.name ?? record.sellerName ?? '').trim();
  const title = [property, seller ? `${t('Seller (purchase)')}: ${seller}` : '']
    .filter(Boolean)
    .join(' — ');
  return { title: title || reference, reference };
}
export const labelOf = (record: Record<string, unknown>) =>
  String(
    record.name ??
      bookingIdentity(record)?.title ??
      purchaseIdentity(record)?.title ??
      record.reference ??
      record.number ??
      record.title ??
      record.code ??
      (record.booking && typeof record.booking === 'object'
        ? (record.booking as Record<string, unknown>).reference
        : undefined) ??
      t('Record'),
  );
export const moneyFields =
  /^(price|basePrice|sellingPrice|buyPrice|salePrice|listedPrice|listPrice|askingPrice|taxes|legalFees|brokerage|brokerageFee|sellingExpensesTotal|sellingCosts|otherCosts|charges|amount|expectedAmount|expectedTotal|total|totalCost|totalDealCost|totalBuyPrice|totalExpenses|totalInvestedCost|totalSalesRevenue|totalRealizedProfit|totalNetProfit|discount|deduction|customDeduction|customRefundAmount|refundable|refundAmount|debit|credit|balance|openingBalance|closingBalance|paid|outstanding|overdue|collected|unallocated|advanceCredit|downPayment|netSales|verifiedCollections|commission|totalCommission|commissionPaid|commissionPending|promiseAmount|netIncome|assets|liabilities|equity)$/i;
