import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Bell,
  BookOpen,
  Building2,
  ChartNoAxesCombined,
  CircleUserRound,
  Coins,
  FileSpreadsheet,
  Files,
  HandCoins,
  Landmark,
  LayoutDashboard,
  ListTodo,
  QrCode,
  ReceiptText,
  Settings2,
  ShieldCheck,
  UserPlus,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { actionsFor, resources, resourcePath } from '../features/resources/catalog';
import { can } from '../stores/auth';

export type NavigationPage = {
  to: string;
  label: string;
  icon: LucideIcon;
  permissions?: string[];
  anyPermission?: string[];
  aliases?: string[];
};

type NavigationGroup = {
  id: string;
  label: string;
  icon: LucideIcon;
  pages: NavigationPage[];
};

function resourcePage(slug: string, label?: string, aliases?: string[]): NavigationPage {
  const resource = resources.find((item) => item.slug === slug)!;
  return {
    to: '/' + slug,
    label: label ?? resource.label,
    icon: resource.icon,
    permissions: [resource.permission],
    aliases,
  };
}

export const dashboardPage = { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard };
export const reportsPage: NavigationPage = {
  to: '/reports',
  label: 'Reports',
  icon: ChartNoAxesCombined,
  permissions: ['reports.read'],
};
const report = (
  kind: string,
  label: string,
  icon: LucideIcon,
  finance = false,
): NavigationPage => ({
  to: '/reports?kind=' + kind,
  label,
  icon,
  permissions: finance ? ['reports.read', 'finance.read'] : ['reports.read'],
});
const settings: NavigationPage = {
  to: '/settings',
  label: 'Settings',
  icon: Settings2,
  permissions: ['projects.read'],
};
const customers = resourcePage('customers', 'Customers / buyers');
const customerLedger: NavigationPage = {
  to: '/customers/ledgers',
  label: 'Customer ledger',
  icon: FileSpreadsheet,
  permissions: ['customers.read', 'reports.read'],
  aliases: ['/members/ledgers'],
};
const customerQr: NavigationPage = {
  to: '/customers/qr',
  label: 'Customer QR codes',
  icon: QrCode,
  permissions: ['customers.read'],
  aliases: ['/members/qr'],
};
const addCustomer: NavigationPage = {
  to: '/customers/register',
  label: 'Add customer',
  icon: UserPlus,
  permissions: ['customers.create'],
  aliases: ['/members/register'],
};
const purchasePage: NavigationPage = {
  to: '/property-lifecycle',
  label: 'Purchases',
  icon: Coins,
  permissions: ['reports.read'],
  aliases: ['/property-purchases'],
};
export const buyProperty: NavigationPage = {
  to: purchasePage.to + '?create=1',
  label: 'Record a purchase',
  icon: Building2,
  permissions: ['reports.read', 'finance.read', 'finance.post'],
};
const pendingReceivables = report('outstanding', 'Pending receivables', ReceiptText);
const pendingPayables = report('invoice-aging-purchase', 'Pending payables', HandCoins, true);
const recovery = resourcePage('recovery', 'Payment recovery');
const collections = resourcePage('collections');
const supplierPayments = resourcePage('supplier-payments');
const propertyExpenses = resourcePage('expenses', 'Expenses');
const investments = resourcePage('capital-transactions', 'Partner transactions');
const sellProperty: NavigationPage = {
  to: '/bookings/new',
  label: 'Sell property',
  icon: Building2,
  permissions: ['bookings.create'],
};
const bank = resourcePage('bank-accounts');
const documents: NavigationPage = {
  to: '/documents',
  label: 'Documents',
  icon: Files,
  permissions: ['documents.read'],
};
const ownership = [
  resourcePage('ndcs'),
  resourcePage('transfers'),
  resourcePage('possessions'),
  resourcePage('cancellations'),
  resourcePage('refunds'),
];
const forms: NavigationPage[] = [
  {
    to: '/forms/transfer',
    label: 'Transfer form',
    icon: Files,
    anyPermission: ['transfers.request', 'transfers.approve', 'documents.manage'],
  },
  {
    to: '/forms/plot-allotment',
    label: 'Plot allotment letter',
    icon: Files,
    anyPermission: ['bookings.read', 'documents.manage'],
  },
  {
    to: '/forms/possession',
    label: 'Possession letter',
    icon: Files,
    anyPermission: ['bookings.read', 'documents.manage'],
  },
];

export const navigationGroups: NavigationGroup[] = [
  {
    id: 'property',
    label: 'Property & deals',
    icon: Building2,
    pages: [
      resourcePage('projects'),
      resourcePage('inventory'),
      purchasePage,
      resourcePage('bookings', 'Sales'),
      resourcePage('payment-plans', 'Bookings'),
    ],
  },
  {
    id: 'people',
    label: 'People',
    icon: Users,
    pages: [
      customers,
      resourcePage('vendors'),
      resourcePage('suppliers'),
      resourcePage('partners', 'Partners'),
    ],
  },
  {
    id: 'payments',
    label: 'Payments & expenses',
    icon: HandCoins,
    pages: [
      collections,
      recovery,
      pendingReceivables,
      resourcePage('installments'),
      supplierPayments,
      pendingPayables,
      propertyExpenses,
    ],
  },
  {
    id: 'accounts',
    label: 'Accounts',
    icon: Landmark,
    pages: [
      bank,
      customerLedger,
      report('vendor-ledger', 'Supplier ledger', BookOpen, true),
      investments,
      resourcePage('accounts'),
      resourcePage('journals'),
      report('balance-sheet', 'Financial statements', FileSpreadsheet, true),
      resourcePage('accounting-periods'),
    ],
  },
  {
    id: 'ownership',
    label: 'Documents & ownership',
    icon: Files,
    pages: [
      documents,
      {
        to: '/notices',
        label: 'Notices & letter history',
        icon: Files,
        permissions: ['documents.manage'],
      },
      ...ownership,
      ...forms,
    ],
  },
  {
    id: 'administration',
    label: 'Administration',
    icon: ShieldCheck,
    pages: [
      resourcePage('users', undefined, ['/employees']),
      resourcePage('roles'),
      resourcePage('audit'),
      settings,
    ],
  },
];

const contextual: { page: NavigationPage; parent: string }[] = [
  { page: addCustomer, parent: customers.to },
  { page: customerQr, parent: customers.to },
  { page: sellProperty, parent: '/bookings' },
  { page: resourcePage('document-templates'), parent: documents.to },
  { page: { to: '/my-work', label: 'My work', icon: ListTodo }, parent: dashboardPage.to },
];
const personalPages = [
  { to: '/notifications', label: 'Notifications', icon: Bell },
  { to: '/profile', label: 'My profile', icon: CircleUserRound },
];

export function canVisit(page: NavigationPage) {
  return (page.permissions?.every(can) ?? true) && (page.anyPermission?.some(can) ?? true);
}

export const navigationPages: NavigationPage[] = [
  dashboardPage,
  ...navigationGroups.flatMap((group) => group.pages),
  reportsPage,
  ...contextual.map(({ page }) => page),
  ...personalPages,
];

export function navigationContext(path: string, search = '') {
  const pathname = path.replace(/\/+$/, '').toLowerCase();
  const kind = new URLSearchParams(search).get('kind');
  const reportPage =
    pathname === '/reports' && kind
      ? navigationPages.find((page) => page.to === '/reports?kind=' + kind)
      : undefined;
  const match =
    reportPage ??
    navigationPages.find((page) => page.to === pathname || page.aliases?.includes(pathname)) ??
    navigationPages.find((page) =>
      [page.to, ...(page.aliases ?? [])].some((path) => pathname.startsWith(path + '/')),
    );
  const activeTo = contextual.find(({ page }) => page === match)?.parent ?? match?.to;
  const group = navigationGroups.find((section) =>
    section.pages.some((page) => page.to === activeTo),
  );
  return { page: match, activeTo, group };
}

const relatedPages: Record<string, NavigationPage[]> = {
  '/inventory': [purchasePage],
  '/customers': [customerLedger, customerQr],
  '/vendors': [supplierPayments],
  '/partners': [investments],
  '/bank-accounts': [
    report('cash-book', 'Cash book', BookOpen, true),
    report('bank-book', 'Bank book', BookOpen, true),
  ],
  '/transfers': [forms[0]!],
  '/possessions': [forms[2]!],
};
export const relatedNavigation = (path: string) => (relatedPages[path] ?? []).filter(canVisit);

export function createOperation(slug: string) {
  const resource = resources.find((item) => item.slug === slug);
  return (
    resource &&
    actionsFor(resource).find(
      (operation) => operation.method === 'post' && operation.path === resourcePath(resource),
    )
  );
}

export function workflowShortcuts() {
  const workflows: NavigationPage[] = [
    buyProperty,
    sellProperty,
    {
      to: collections.to + '?create=1',
      label: 'Receive payment',
      icon: ArrowDownToLine,
      permissions: ['payments.read', 'payments.create'],
    },
    {
      to: supplierPayments.to + '?create=1',
      label: 'Make payment',
      icon: ArrowUpFromLine,
      permissions: ['finance.read', 'finance.post'],
    },
    {
      ...propertyExpenses,
      to: '/expenses?create=1',
      label: 'Add expense',
      permissions: ['finance.read', 'finance.post'],
    },
    addCustomer,
    canVisit(pendingReceivables)
      ? { ...pendingReceivables, label: 'View pending payments' }
      : { ...recovery, label: 'View pending payments' },
  ];
  return workflows.filter(canVisit);
}
