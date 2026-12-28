import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { allPages } from '../../lib/pages';
import { type Row } from '../../lib/types';

export type ExpenseType = 'GENERAL' | 'PROPERTY';
export type Category = { name: string; appliesTo: ExpenseType | 'BOTH'; accountId: string | null };
type Option = { value: string; label: string };
type NamedAccount = { id: string; name: string };
export type VoucherCompany = { name: string; address: string; phone: string; email: string };
export type ExpenseSettings = {
  company?: VoucherCompany | null;
  categories: Category[];
  recordedCategories: string[];
  cash: NamedAccount | null;
  banks: { accountId: string; name: string }[];
};

export const expenseTypes = [
  { value: 'GENERAL', label: 'General expense' },
  { value: 'PROPERTY', label: 'Property expense' },
];
export const paymentMethods = [
  { value: 'CASH', label: 'Cash' },
  { value: 'BANK_TRANSFER', label: 'Bank transfer' },
  { value: 'CHEQUE', label: 'Cheque' },
  { value: 'CARD', label: 'Card' },
  { value: 'OTHER', label: 'Other' },
];

export const allOption = (label: string): Option => ({ value: '', label });
export const rowOptions = (rows: Row[] | undefined, field = 'name'): Option[] =>
  (rows ?? []).map((record) => ({
    value: String(record.id),
    label: String(record[field] ?? record.id),
  }));

export function useExpenseSettings(projectId: string, enabled = true) {
  return useQuery({
    queryKey: ['expense-settings', projectId],
    enabled: !!projectId && enabled,
    queryFn: ({ signal }) =>
      api<ExpenseSettings>(`/projects/${projectId}/expense-settings`, { signal }),
  });
}

export function useExpenseOptions(projectId: string, resource: string, enabled: boolean) {
  return useQuery({
    queryKey: ['expense-options', projectId, resource],
    enabled: !!projectId && enabled,
    queryFn: ({ signal }) =>
      resource === 'accounts'
        ? api<Row[]>(`/projects/${projectId}/accounts`, { signal })
        : allPages<Row>(`/projects/${projectId}/${resource}`, signal),
  });
}

export const specialCategoryKinds = new Map([
  ['Dealer Commission', 'DEALER_COMMISSION'],
  ['Property Buyback', 'BUYBACK'],
  ['Customer Refund', 'CUSTOMER_REFUND'],
  ['Supplier Payment', 'SUPPLIER_PAYMENT'],
]);
export const payeeTypes = [
  { value: 'CUSTOMER', label: 'Customer' },
  { value: 'SUPPLIER', label: 'Supplier' },
  { value: 'EMPLOYEE', label: 'Employee' },
  { value: 'AGENT', label: 'Dealer / agent' },
  { value: 'OTHER', label: 'Other' },
];
export const paymentStatuses = [
  { value: 'PENDING', label: 'Unpaid' },
  { value: 'PARTIAL', label: 'Partially paid' },
  { value: 'PAID', label: 'Paid' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'REVERSED', label: 'Reversed' },
];
