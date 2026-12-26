import { expenseTypes, paymentMethods } from '../expenses/expense-options';
import { z } from 'zod';
import { calendarDay, humanize } from '../../lib/format';

const reportGroups: Record<string, string[]> = {
  'Property reports': ['inventory', 'deal-profitability'],
  'Sales reports': [
    'sales-payment-report',
    'sales',
    'collections',
    'product-sales-report',
    'sales-by-clients-top-5',
    'sales-by-products-top-5',
    'sale-order-report',
    'invoice-aging-sales',
    'detailed-sales-report',
    'sales-return-report',
    'dealer-sales',
  ],
  'Purchase reports': [
    'product-purchase-report',
    'purchase-report',
    'purchase-order-report',
    'detailed-purchase-report',
    'purchase-return-report',
  ],
  'Profit & loss reports': [
    'pnl-cogs-periodic',
    'pnl-stock-change-periodic',
    'pnl-cogs',
    'pnl-opening-closing-stock',
    'productwise-profit-loss',
    'invoicewise-profit-loss',
    'clientwise-profit-loss',
  ],
  'Recovery reports': ['installments', 'outstanding', 'ageing', 'defaulters'],
  'Expense reports': [
    'expense-report',
    'detailed-expense-report',
    'project-expense-report',
    'payee-expense-report',
    'outstanding-payables',
    'property-buyback-report',
    'customer-refund-report',
    'payment-voucher-register',
    'expense-payment-history',
  ],
  'Financial statements': ['balance-sheet', 'trial-balance', 'income-statement', 'cash-flow'],
  'Ledgers & books': ['ledger', 'cash-book', 'bank-book'],
  'Other financial reports': [
    'inventory-report',
    'inventory-valuation-fifo',
    'day-book',
    'tax-report',
  ],
  'Supplier reports': ['invoice-aging-purchase', 'vendor-ledger'],
  'Customer reports': ['customer-statement'],
  'Ownership reports': ['ndcs', 'transfers', 'cancellations', 'refunds', 'possession'],
};
const financialKinds = new Set([
  ...reportGroups['Purchase reports']!,
  ...reportGroups['Supplier reports']!,
  ...reportGroups['Profit & loss reports']!,
  ...reportGroups['Expense reports']!,
  ...reportGroups['Financial statements']!,
  ...reportGroups['Other financial reports']!,
  ...reportGroups['Ledgers & books']!,
]);
const reportLabels: Record<string, string> = {
  'sales-payment-report': 'Sales and Payments',
  'product-sales-report': 'Sales by Property Type',
  'sales-by-clients-top-5': 'Top 5 Customers by Sales',
  'sales-by-products-top-5': 'Top 5 Property Types by Sales',
  'sale-order-report': 'Draft Bookings',
  'invoice-aging-sales': 'Sales Receivables Ageing',
  'detailed-sales-report': 'Detailed Sales Report',
  'sales-return-report': 'Booking Cancellations',
  'product-purchase-report': 'Purchases by Property Type',
  'purchase-report': 'Purchase Report',
  'invoice-aging-purchase': 'Supplier Balances by Purchase Age',
  'purchase-order-report': 'Draft Purchases',
  'detailed-purchase-report': 'Detailed Purchase Report',
  'purchase-return-report': 'Voided Purchases',
  'pnl-cogs-periodic': 'Periodic P&L by Cost of Sales',
  'pnl-stock-change-periodic': 'Periodic P&L by Stock Change',
  'pnl-cogs': 'P&L by Cost of Sales',
  'pnl-opening-closing-stock': 'P&L by Opening and Closing Stock',
  'productwise-profit-loss': 'Profit and Loss by Property Type',
  'invoicewise-profit-loss': 'Profit and Loss by Booking',
  'clientwise-profit-loss': 'Profit and Loss by Customer',
  'balance-sheet': 'Balance Sheet',
  'trial-balance': 'Trial Balance',
  'expense-report': 'Expense Summary by Category',
  'project-expense-report': 'Project-wise Expenses',
  'payee-expense-report': 'Payee-wise Expenses',
  'outstanding-payables': 'Outstanding Payables',
  'property-buyback-report': 'Property Buyback Report',
  'customer-refund-report': 'Customer Refund Report',
  'payment-voucher-register': 'Payment Voucher Register',
  'expense-payment-history': 'Expense Payment History',
  'detailed-expense-report': 'Detailed Expense Report',
  'inventory-report': 'Inventory Report',
  'inventory-valuation-fifo': 'Inventory by Purchase Cost',
  'day-book': 'Day Book Report',
  'cash-flow': 'Cash Flow Statement',
  'tax-report': 'Tax Reports',
  collections: 'Payments received',
  outstanding: 'Pending receivables',
  ageing: 'Receivables by due date',
  defaulters: 'Customers with overdue payments',
  'vendor-ledger': 'Supplier ledger',
  'income-statement': 'Profit and Loss',
  'customer-statement': 'Customer account statement',
  'deal-profitability': 'Property deal profit',
};
export const reportLabel = (kind: string) => reportLabels[kind] ?? humanize(kind);

const defaultReport = 'sales-payment-report';
export type ReportField =
  | 'phase'
  | 'customerId'
  | 'bookingId'
  | 'assignedTo'
  | 'vendorId'
  | 'accountId'
  | 'granularity'
  | 'unitId'
  | 'expenseType'
  | 'category'
  | 'method'
  | 'expenseStatus'
  | 'search';
export type ReportValues = Record<string, string>;
type DateMode = 'month' | 'optional' | 'as-of' | 'none';
const bookingFields = ['phase', 'customerId', 'bookingId', 'assignedTo'] as const;
const purchaseFields = ['phase', 'vendorId'] as const;
const noDate = new Set([
  'inventory',
  'inventory-report',
  'defaulters',
  'dealer-sales',
  ...reportGroups['Ownership reports']!,
]);
const optionalDates = new Set([
  'deal-profitability',
  'outstanding-payables',
  'inventory-valuation-fifo',
  'customer-statement',
  'outstanding',
  'ageing',
]);
const fields: Partial<Record<string, readonly ReportField[]>> = {
  ...Object.fromEntries(
    [
      ...reportGroups['Sales reports']!.filter((kind) => kind !== 'dealer-sales'),
      ...reportGroups['Recovery reports']!,
      ...reportGroups['Ownership reports']!,
    ].map((kind) => [kind, bookingFields]),
  ),
  ...Object.fromEntries(
    [...reportGroups['Purchase reports']!, 'invoice-aging-purchase'].map((kind) => [
      kind,
      purchaseFields,
    ]),
  ),
  ...Object.fromEntries(
    reportGroups['Expense reports']!.map((kind) => [
      kind,
      [
        'expenseType',
        'category',
        'unitId',
        'method',
        'expenseStatus',
        'search',
        'accountId',
        'phase',
      ],
    ]),
  ),
  'payment-voucher-register': ['method', 'search'],
  'property-buyback-report': ['customerId', 'unitId', 'expenseStatus'],
  'customer-refund-report': ['customerId', 'unitId', 'expenseStatus'],
  inventory: ['phase'],
  'inventory-report': ['phase'],
  'customer-statement': ['customerId', 'phase', 'bookingId'],
  'vendor-ledger': ['vendorId', 'accountId'],
  'cash-book': ['vendorId'],
  'bank-book': ['accountId', 'vendorId'],
  ledger: ['accountId', 'vendorId'],
  'pnl-cogs-periodic': ['granularity'],
  'pnl-stock-change-periodic': ['granularity'],
};

export function reportDefinitions(finance: boolean) {
  return Object.entries(reportGroups).flatMap(([category, kinds]) =>
    kinds
      .filter((kind) => finance || !financialKinds.has(kind))
      .map((kind) => ({
        kind,
        category,
        label: reportLabel(kind),
        fields: fields[kind] ?? [],
        dates: (noDate.has(kind)
          ? 'none'
          : kind === 'balance-sheet'
            ? 'as-of'
            : optionalDates.has(kind)
              ? 'optional'
              : 'month') as DateMode,
        required:
          kind === 'customer-statement'
            ? ('customerId' as const)
            : kind === 'vendor-ledger'
              ? ('vendorId' as const)
              : undefined,
      })),
  );
}

export type ReportDefinition = ReturnType<typeof reportDefinitions>[number];
export function selectedReport(reports: ReportDefinition[], requested: string | null) {
  return (
    reports.find(({ kind }) => kind === requested) ??
    reports.find(({ kind }) => kind === defaultReport) ??
    reports[0]!
  );
}

export const periods = ['daily', 'weekly', 'monthly'] as const;
const iso = z.iso.date();
const id = z.uuid();
const validDate = (value: string | null) => value === '' || iso.safeParse(value).success;
const dateKeys = (report: ReportDefinition) =>
  report.dates === 'none' ? [] : report.dates === 'as-of' ? ['to'] : ['from', 'to'];

export function reportValues(
  report: ReportDefinition,
  params: URLSearchParams,
  timezone: string,
  now = new Date(),
): ReportValues {
  const values: ReportValues = { kind: report.kind };
  const keys = dateKeys(report);
  const today = calendarDay(now, timezone);
  const [year, month] = today.split('-').map(Number);
  const end = new Date(Date.UTC(year!, month!, 0)).getUTCDate();
  const defaults: ReportValues =
    report.dates === 'month'
      ? { from: today.slice(0, 7) + '-01', to: today.slice(0, 7) + '-' + end }
      : report.dates === 'as-of'
        ? { to: today }
        : {};
  const explicit = keys.some((key) => validDate(params.get(key)));
  for (const key of keys) {
    const raw = params.get(key);
    values[key] = explicit ? (validDate(raw) ? raw! : '') : (defaults[key] ?? '');
  }
  if (values.from && values.to && values.from > values.to) {
    values.from = defaults.from ?? '';
    values.to = defaults.to ?? '';
  }
  for (const field of report.fields) {
    const value = params.get(field) ?? '';
    switch (field) {
      case 'granularity':
        values[field] = periods.find((period) => period === value) ?? 'monthly';
        break;
      case 'expenseType':
        values[field] = expenseTypes.some((entry) => entry.value === value) ? value : '';
        break;
      case 'method':
        values[field] = paymentMethods.some((entry) => entry.value === value) ? value : '';
        break;
      case 'expenseStatus':
        values[field] = ['ALL', 'DRAFT', 'POSTED', 'REVERSED'].includes(value) ? value : 'POSTED';
        break;
      case 'phase':
      case 'category':
        values[field] = value.length <= 100 ? value : '';
        break;
      case 'search':
        values[field] = value.length <= 200 ? value : '';
        break;
      default:
        values[field] = id.safeParse(value).success ? value : '';
    }
  }
  return values;
}

export function switchReport(
  current: ReportDefinition,
  next: ReportDefinition,
  applied: ReportValues,
  timezone: string,
) {
  const compatible = [
    ...next.fields.filter((field) => current.fields.includes(field)),
    ...(current.dates === next.dates ? dateKeys(next) : []),
  ];
  return reportValues(
    next,
    new URLSearchParams(compatible.map((key) => [key, applied[key] ?? ''])),
    timezone,
  );
}

export const requestFilters = (values: ReportValues) =>
  Object.fromEntries(Object.entries(values).filter(([, value]) => value !== ''));
