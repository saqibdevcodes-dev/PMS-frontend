import {
  Building2,
  Grid2X2,
  Users,
  BookOpen,
  CreditCard,
  ReceiptText,
  HandCoins,
  Coins,
  UserRoundCheck,
  ShieldCheck,
  ArrowLeftRight,
  Undo2,
  KeyRound,
  Files,
  ListTodo,
  SlidersHorizontal,
  Landmark,
  FileSpreadsheet,
  Store,
  CalendarRange,
  type LucideIcon,
} from 'lucide-react';
import { asRows, row, type Operation, type Row } from '../../lib/types';
import { operations, projectRoot } from '../../lib/contract';
import { can, useAuth } from '../../stores/auth';
export type Resource = {
  slug: string;
  label: string;
  singular: string;
  api: string;
  icon: LucideIcon;
  group: string;
  description: string;
  columns: string[];
  global?: boolean;
  permission: string;
  report?: string;
  views?: boolean;
};
export const resources: Resource[] = [
  {
    slug: 'accounting-periods',
    label: 'Financial periods',
    singular: 'financial period',
    api: 'accounting-periods',
    icon: CalendarRange,
    group: 'Accounts & administration',
    permission: 'finance.read',
    description:
      'Review accounting dates and permanently close completed periods. Closed periods cannot receive new postings.',
    columns: ['startDate', 'endDate', 'locked'],
  },
  {
    slug: 'projects',
    label: 'Projects',
    singular: 'project',
    api: 'projects',
    icon: Building2,
    group: 'Workspace',
    global: true,
    views: true,
    permission: 'projects.read',
    description: 'Create and manage your property developments.',
    columns: [
      'name',
      'location',
      'features',
      'paymentRules',
      'saleableLand',
      'regionalSettings',
      'createdAt',
    ],
  },
  {
    slug: 'inventory',
    label: 'Properties',
    singular: 'property',
    api: 'units',
    icon: Grid2X2,
    group: 'Sales & customers',
    permission: 'inventory.read',
    description: 'View property availability, area, price and photos.',
    columns: ['number', 'bookings', 'phase', 'size', 'price', 'status'],
    views: true,
  },
  {
    slug: 'customers',
    label: 'Customers',
    singular: 'customer',
    api: 'customers',
    icon: Users,
    group: 'Sales & customers',
    permission: 'customers.read',
    views: true,
    description: 'Manage customer photos, contact details and computerized allotment files.',
    columns: ['name', 'bookings', 'paymentStatus', 'email', 'phone', 'identityLast4', 'createdAt'],
  },
  {
    slug: 'bookings',
    label: 'Bookings',
    singular: 'booking',
    api: 'bookings',
    icon: BookOpen,
    group: 'Sales & customers',
    permission: 'bookings.read',
    description: 'Create bookings and track their payment status.',
    columns: [
      'unit',
      'customer',
      'paymentType',
      'total',
      'paid',
      'outstanding',
      'nextDue',
      'invoiceNumber',
      'status',
      'createdAt',
      'reference',
    ],
  },
  {
    slug: 'payment-plans',
    label: 'Installment plans',
    singular: 'installment plan',
    api: 'payment-plans',
    icon: SlidersHorizontal,
    group: 'Sales & customers',
    permission: 'bookings.read',
    description: 'Set installment amounts and dates for new bookings.',
    columns: ['name', 'createdAt'],
  },
  {
    slug: 'installments',
    label: 'Installments',
    singular: 'installment',
    api: 'installments',
    icon: ReceiptText,
    group: 'Payments & follow-ups',
    permission: 'reports.read',
    report: 'installments',
    description: 'View installment dates, amounts paid and balances due.',
    columns: ['reference', 'dueDate', 'amount', 'paid', 'outstanding', 'lateDays'],
  },
  {
    slug: 'collections',
    label: 'Payments Received',
    singular: 'payment',
    api: 'payments',
    icon: CreditCard,
    group: 'Payments & follow-ups',
    permission: 'payments.read',
    description: 'Record received payments, attach proof and verify receipts.',
    columns: ['booking', 'amount', 'method', 'paidAt', 'status'],
  },
  {
    slug: 'recovery',
    label: 'Overdue payments',
    singular: 'recovery case',
    api: 'recovery-cases',
    icon: HandCoins,
    group: 'Payments & follow-ups',
    permission: 'recovery.manage',
    description: 'Follow up overdue customer payments.',
    columns: ['booking', 'employee', 'status', 'createdAt'],
  },
  {
    slug: 'ndcs',
    label: 'Clearance certificates',
    singular: 'clearance request',
    api: 'ndcs',
    icon: UserRoundCheck,
    group: 'Ownership',
    permission: 'bookings.read',
    description: 'Check identity, documents and unpaid amounts before issuing clearance.',
    columns: ['reference', 'booking', 'status', 'issuedAt', 'expiresAt'],
  },
  {
    slug: 'transfers',
    label: 'Transfers',
    singular: 'transfer',
    api: 'transfers',
    icon: ArrowLeftRight,
    group: 'Ownership',
    permission: 'bookings.read',
    description: 'Change property ownership and keep its history.',
    columns: ['reference', 'booking', 'buyer', 'charges', 'status', 'completedAt'],
  },
  {
    slug: 'cancellations',
    label: 'Cancellations',
    singular: 'cancellation',
    api: 'cancellations',
    icon: Undo2,
    group: 'Ownership',
    permission: 'bookings.read',
    description: 'Review booking cancellations, deductions and refunds.',
    columns: ['id', 'booking', 'deduction', 'refundable', 'status'],
  },
  {
    slug: 'refunds',
    label: 'Refunds',
    singular: 'refund',
    api: 'refunds',
    icon: HandCoins,
    group: 'Ownership',
    permission: 'reports.read',
    report: 'refunds',
    description: 'Track refunds and their payments.',
    columns: ['bookingReference', 'customerName', 'amount', 'status', 'paidAt'],
  },
  {
    slug: 'possessions',
    label: 'Possession',
    singular: 'possession request',
    api: 'possessions',
    icon: KeyRound,
    group: 'Ownership',
    permission: 'bookings.read',
    description: 'Record inspections, resolve issues and hand over properties.',
    columns: ['id', 'booking', 'status', 'inspectionAt', 'handoverAt'],
  },
  {
    slug: 'accounts',
    label: 'Chart of accounts',
    singular: 'account',
    api: 'accounts',
    icon: Landmark,
    group: 'Accounts & administration',
    permission: 'finance.read',
    description: 'Manage asset, liability, equity, revenue and expense accounts.',
    columns: ['code', 'name', 'type', 'category', 'parentId', 'active'],
  },
  {
    slug: 'journals',
    label: 'Accounting vouchers',
    singular: 'voucher',
    api: 'journals',
    icon: FileSpreadsheet,
    group: 'Accounts & administration',
    permission: 'finance.read',
    description: 'Post vouchers and review journal entries.',
    columns: ['reference', 'description', 'postedAt'],
  },
  {
    slug: 'bank-accounts',
    label: 'Bank accounts',
    singular: 'bank account',
    api: 'bank-accounts',
    icon: Landmark,
    group: 'Accounts & administration',
    permission: 'finance.read',
    description: 'Manage project bank accounts and match statement entries.',
    columns: ['name', 'iban', 'accountId'],
  },
  {
    slug: 'dealers',
    label: 'Dealers / agents',
    singular: 'dealer',
    api: 'dealers',
    icon: UserRoundCheck,
    group: 'People',
    permission: 'dealers.read',
    description: 'Manage dealers, booking commissions and outstanding commission payments.',
    columns: [
      'name',
      'phone',
      'commissionPercent',
      'totalCommission',
      'commissionPaid',
      'commissionPending',
      'commissionNeedsReview',
      'active',
    ],
  },
  {
    slug: 'vendors',
    label: 'Seller (purchase)',
    singular: 'seller (purchase)',
    api: 'vendors',
    icon: Store,
    group: 'Accounts & administration',
    permission: 'finance.read',
    description: 'Manage seller (purchase) contacts, suppliers and contractors for this project.',
    columns: ['name', 'category', 'phone', 'email', 'address'],
  },
  {
    slug: 'suppliers',
    label: 'Suppliers',
    singular: 'supplier',
    api: 'vendors',
    icon: Store,
    group: 'Accounts & administration',
    permission: 'finance.read',
    description: 'Manage suppliers for this project.',
    columns: ['name', 'category', 'phone', 'email', 'address'],
  },
  {
    slug: 'supplier-payments',
    label: 'Supplier payments',
    singular: 'supplier payment voucher',
    api: 'supplier-payments',
    icon: HandCoins,
    group: 'Accounts & administration',
    permission: 'finance.read',
    description: 'Pay suppliers, apply partial payments to purchases and keep payment vouchers.',
    columns: ['reference', 'vendor', 'purchase', 'amount', 'paidAt', 'method', 'status'],
  },
  {
    slug: 'expenses',
    label: 'Expenses',
    singular: 'expense voucher',
    api: 'expenses',
    icon: ReceiptText,
    group: 'Accounts & administration',
    permission: 'finance.read',
    description: 'Record expenses, manage payables and generate payment vouchers.',
    columns: [
      'reference',
      'category',
      'treatment',
      'description',
      'unit',
      'expenseAccount',
      'amount',
      'incurredAt',
      'status',
    ],
  },
  {
    slug: 'partners',
    label: 'Partners & capital',
    singular: 'partner',
    api: 'partners',
    icon: Users,
    group: 'Accounts & administration',
    permission: 'finance.read',
    description: 'Manage partners and view their capital balances.',
    columns: [
      'name',
      'phone',
      'email',
      'sharePercent',
      'capitalAccount',
      'contributions',
      'withdrawals',
      'balance',
    ],
  },
  {
    slug: 'capital-transactions',
    label: 'Capital transactions',
    singular: 'partner transaction',
    api: 'capital-transactions',
    icon: Coins,
    group: 'Accounts & administration',
    permission: 'finance.read',
    description: 'Record partner investments and withdrawals using accounting vouchers.',
    columns: ['reference', 'partner', 'kind', 'amount', 'transactedAt', 'description', 'status'],
  },
  {
    slug: 'property-purchases',
    label: 'Property purchases',
    singular: 'property purchase',
    api: 'property-purchases',
    icon: Building2,
    group: 'Accounts & administration',
    permission: 'finance.read',
    description:
      'Record property purchases, review costs and post amounts owed to seller (purchase) contacts.',
    columns: [
      'title',
      'unit',
      'vendor',
      'purchaseDate',
      'price',
      'otherCosts',
      'total',
      'status',
      'reference',
    ],
  },
  {
    slug: 'document-templates',
    label: 'Document templates',
    singular: 'template',
    api: 'document-templates',
    icon: Files,
    group: 'Accounts & administration',
    permission: 'documents.read',
    description: 'Create reusable templates for property documents.',
    columns: ['name', 'version'],
  },
  {
    slug: 'users',
    label: 'System users',
    singular: 'system user',
    api: 'users',
    icon: Users,
    group: 'Administration',
    global: true,
    permission: 'users.manage',
    description: 'Manage system user photos, roles and access.',
    columns: ['name', 'photoId', 'email', 'active', 'roles', 'projects'],
  },
  {
    slug: 'roles',
    label: 'Roles & permissions',
    singular: 'role',
    api: 'roles',
    icon: ShieldCheck,
    group: 'Administration',
    global: true,
    permission: 'roles.manage',
    description: 'Choose what each employee can view and change.',
    columns: ['name', 'permissions'],
  },
  {
    slug: 'audit',
    label: 'Activity log',
    singular: 'audit record',
    api: 'audit',
    icon: ListTodo,
    group: 'Administration',
    permission: 'audit.read',
    description: 'See who changed each record and when.',
    columns: ['action', 'actorId', 'entityId', 'createdAt'],
  },
];
export const resourcePath = (r: Resource) => (r.global ? '/' + r.api : projectRoot + '/' + r.api);
const stateRules: Record<string, string[]> = {
  '/verification': ['PENDING'],
  '/confirm': ['DRAFT'],
  '/verify': ['PENDING'],
  '/reverse': ['CLEARED'],

  '/allocate-advance': ['CLEARED'],
  '/cancel': ['ACTIVE'],

  '/issue': ['PENDING'],
  '/complete': ['PENDING', 'APPROVED'],
  '/withdraw': ['PENDING'],
  '/handover': ['PENDING', 'APPROVED'],
  '/pay': ['PENDING', 'APPROVED'],

  '/status': ['AVAILABLE', 'BLOCKED'],
};
export function allowedAction(op: Operation, record?: Row): boolean {
  if (op.path.includes('/bookings/{id}/commission')) return false;
  if (!can(op.permission)) return false;
  if (op.path.includes('/dealers/') && op.path.includes('/allocations')) return false;
  if (op.path === '/users' && op.method === 'post') return can('roles.manage');
  if (!record) return true;
  if (op.path.startsWith('/users/{id}/') && op.method === 'delete') return false;
  if (op.method === 'delete' && op.path === '/users/{id}') {
    return (
      can('roles.manage') &&
      record.id !== useAuth.getState().user?.id &&
      !asRows(record.roles).some((link) => row(link.role).name === 'Super Admin')
    );
  }
  if (op.method === 'delete' && op.path.endsWith('/customers/{id}') && !can('customers.update'))
    return false;
  if (op.path.includes('/accounting-periods/') && record.locked) return false;
  if (op.path.includes('/nominees')) return false;
  if (op.path === '/roles/{id}' && record.name === 'Super Admin') return false;
  if (op.path.includes('/supplier-payments/'))
    return record.status === 'POSTED' && (op.method !== 'patch' || can('finance.post'));
  if (op.path.includes('/capital-transactions/')) {
    if (op.method === 'delete') return ['POSTED', 'REVERSED'].includes(String(record.status));
    if (op.method === 'patch') return record.status === 'POSTED' && can('finance.post');
    if (op.path.endsWith('/reverse')) return record.status === 'POSTED';
  }
  if (op.path.includes('/property-purchases/')) {
    if (op.method === 'patch' || op.path.endsWith('/post')) return record.status === 'DRAFT';
    if (op.path.endsWith('/void')) return record.status !== 'VOIDED';
    if (op.path.endsWith('/list-for-sale')) return record.status === 'POSTED';
  }
  if (
    /\/units\/\{id\}(?:\/price)?$/.test(op.path) &&
    !['AVAILABLE', 'BLOCKED'].includes(String(record.status))
  )
    return false;
  if (
    op.path.endsWith('/verify') &&
    record.receivedBy === useAuth.getState().user?.id &&
    !can('users.manage')
  )
    return false;
  if (op.path.endsWith('/lock') && record.locked) return false;
  if (op.path.includes('/journals/') && op.path.endsWith('/reverse')) return !record.reversedById;
  const rule = Object.entries(stateRules).find(([suffix]) => op.path.endsWith(suffix));
  return !rule || !record.status || rule[1].includes(String(record.status));
}
export function actionsFor(resource: Resource, record?: Row) {
  const path = resourcePath(resource);
  return operations
    .filter(
      (op) =>
        op.method !== 'get' &&
        !(resource.slug === 'projects' && op.method === 'delete') &&
        !op.path.includes('/portal') &&
        (record
          ? resource.slug === 'projects'
            ? op.path === '/projects/{projectId}'
            : op.path.startsWith(path + '/{id}')
          : op.path === path ||
            (op.path.startsWith(path + '/') &&
              !op.path.slice(path.length).includes('{id}') &&
              !op.path.slice(path.length).includes('{projectId}'))),
    )
    .filter(
      (op) =>
        !(
          ['inventory', 'bookings'].includes(resource.slug) &&
          (op.method === 'delete' || op.path.endsWith('/unassign'))
        ),
    )
    .filter((op) => allowedAction(op, record));
}
export function actionTitle(op: Operation, resource?: Resource) {
  const tail = op.path.split('/').at(-1)!;
  if (tail === 'reverse' && resource?.slug === 'supplier-payments')
    return 'Delete payment (reverse)';
  if (tail === 'units' && op.method === 'post') return 'Add to inventory';
  if (op.path.includes('/property-purchases/') && tail === 'post') return 'Post purchase';
  if (op.path.includes('/property-purchases/') && tail === 'void') return 'Void purchase';
  if (tail === 'verification') return 'Review case documents';
  if (tail === 'verify-fee') return 'Verify transfer fee';
  if (tail === 'complete' && resource?.slug === 'transfers') return 'Complete transfer';
  if (tail === 'reverse' && resource?.slug === 'collections') return 'Reverse payment';
  if (
    resource?.slug === 'collections' &&
    op.method === 'post' &&
    op.path === resourcePath(resource)
  )
    return 'Receive payment';
  if (
    resource?.slug === 'supplier-payments' &&
    op.method === 'post' &&
    tail === 'supplier-payments'
  )
    return 'Make payment';
  if (op.method === 'patch') return 'Edit ' + (resource?.singular ?? 'record');
  if (op.method === 'delete') return resource ? 'Delete ' + resource.singular : 'Revoke session';
  const names: Record<string, string> = {
    verify: 'Verify payment',
    confirm: 'Confirm booking',
    reverse: 'Reverse entry',
    'allocate-advance': 'Adjust advance payment',
    'list-for-sale': 'List for sale',
    issue: 'Issue clearance certificate',
    complete: 'Complete workflow',
    withdraw: 'Withdraw request',
    handover: 'Complete handover',
    inspection: 'Record inspection',
    activities: 'Add activity',
    price: 'Change price',
    status: 'Change availability',
    reschedule: 'Save installment plan',
    nominees: 'Add nominee',
    'revoke-sessions': 'Revoke all sessions',
    'reset-password': 'Send password reset',
    access: 'Change access',
    versions: 'Add plan version',
    import: 'Import properties from CSV',
    pay: 'Pay refund',
    recalculate: 'Recalculate refund',
    lock: 'Lock period',
    reconcile: 'Reconcile bank entry',
    generate: 'Generate document',
  };
  return names[tail] ?? 'Add ' + (resource?.singular ?? 'record');
}
