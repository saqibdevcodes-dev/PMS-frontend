import { useId, useRef, useState, type ReactNode } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { calendarDay } from '../../lib/format';
import { api, queryString } from '../../lib/api';
import { errorMessage } from '../../lib/error-messages';
import { exactMoney, moneyPayload } from '../../lib/exact-money';
import { queryClient } from '../../lib/query';
import { row, asRows, type Row } from '../../lib/types';
import { can } from '../../stores/auth';
import { confirmDiscard, useUnsavedChanges } from '../../hooks/use-unsaved';
import { MoneyInput } from '../../components/MoneyInput';
import { Money } from '../../components/Money';
import { Select } from '../../components/Select';
import { Button, ModalClose, SheetActions, SideSheet } from '../../components/ui';
import {
  allOption,
  paymentMethods,
  rowOptions,
  useExpenseOptions,
  useExpenseSettings,
  payeeTypes,
  specialCategoryKinds,
  type Category,
  type VoucherCompany,
} from './expense-options';

export function ExpenseField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="form-field">
      <span>{label}</span>
      {children}
    </label>
  );
}

export const textValue = (value: unknown) => String(value ?? '');
export const paymentDefaults = (day: string) => ({
  method: 'CASH',
  paymentAccountId: '',
  paidAt: day,
  transactionReference: '',
  remarks: '',
  receivedBy: '',
});
export type PaymentFields = ReturnType<typeof paymentDefaults>;
export function useSubmissionKey() {
  const previous = useRef<{ payload: string; key: string } | undefined>(undefined);
  return (payload: unknown) => {
    const serialized = JSON.stringify(payload);
    if (previous.current?.payload !== serialized)
      previous.current = { payload: serialized, key: crypto.randomUUID() };
    return previous.current.key;
  };
}

export function PaymentInputs({
  projectId,
  value,
  onChange,
  idPrefix,
  minimumDate,
}: {
  projectId: string;
  value: PaymentFields;
  onChange: (value: PaymentFields) => void;
  idPrefix: string;
  minimumDate?: string;
}) {
  const settings = useExpenseSettings(projectId);
  const cash = settings.data?.cash
    ? [{ value: settings.data.cash.id, label: settings.data.cash.name }]
    : [];
  const banks =
    settings.data?.banks.map((item) => ({ value: item.accountId, label: item.name })) ?? [];
  const options =
    value.method === 'CASH' ? cash : value.method === 'OTHER' ? [...cash, ...banks] : banks;
  const requiresRef = ['BANK_TRANSFER', 'CHEQUE'].includes(value.method);
  return (
    <>
      <ExpenseField label="Payment date">
        <input
          required
          id={idPrefix + '-paid-at'}
          type="date"
          min={minimumDate}
          value={value.paidAt}
          onChange={(e) => onChange({ ...value, paidAt: e.target.value })}
        />
      </ExpenseField>
      <ExpenseField label="Payment method">
        <Select
          aria-label="Payment method"
          options={paymentMethods.filter((method) => method.value !== 'CARD')}
          value={value.method}
          onChange={(method) =>
            onChange({ ...value, method, paymentAccountId: '', transactionReference: '' })
          }
        />
      </ExpenseField>
      <ExpenseField label="Payment account">
        <Select
          aria-label="Payment account"
          value={value.paymentAccountId || (options.length === 1 ? options[0]!.value : '')}
          options={[allOption('Choose an account'), ...options]}
          onChange={(paymentAccountId) => onChange({ ...value, paymentAccountId })}
        />
      </ExpenseField>
      <ExpenseField label={value.method === 'CHEQUE' ? 'Cheque number' : 'Payment reference'}>
        <input
          value={value.transactionReference}
          maxLength={200}
          required={requiresRef}
          onChange={(e) => onChange({ ...value, transactionReference: e.target.value })}
        />
      </ExpenseField>
      {settings.isSuccess && !options.length && (
        <p className="expense-full" role="alert">
          Configure a payment account for this method first.
        </p>
      )}
    </>
  );
}
export function paymentBody(
  value: PaymentFields,
  settings: ReturnType<typeof useExpenseSettings>['data'],
) {
  const cash = settings?.cash?.id ? [settings.cash.id] : [];
  const banks = settings?.banks.map(({ accountId }) => accountId) ?? [];
  const accounts =
    value.method === 'CASH' ? cash : value.method === 'OTHER' ? [...cash, ...banks] : banks;
  return {
    ...value,
    paymentAccountId: value.paymentAccountId || (accounts.length === 1 ? accounts[0] : ''),
    transactionReference: value.transactionReference.trim() || undefined,
  };
}

export function ExpenseForm({
  project,
  unit,
  projects,
  timezone,
  record,
  onClose,
  onSaved,
}: {
  project: string;
  unit: string;
  projects: Row[];
  timezone: string;
  record?: Row;
  onClose: () => void;
  onSaved: (projectId: string, voucherId?: string) => void;
}) {
  const formId = useId();
  const [projectId, setProjectId] = useState(project);
  const selectedProject = projects.find((item) => item.id === projectId);
  const zone = textValue(selectedProject?.timezone) || timezone;
  const currency = textValue(selectedProject?.currency) || 'PKR';
  const today = calendarDay(new Date(), zone);
  const [form, setForm] = useState(() => ({
    category: textValue(record?.category),
    title: textValue(record?.title),
    description: textValue(record?.description),
    remarks: textValue(record?.remarks),
    amount: textValue(record?.amount),
    kind: textValue(record?.kind) || 'OPERATING',
    incurredAt: record?.incurredAt
      ? calendarDay(new Date(textValue(record.incurredAt)), zone)
      : today,
    payeeType: textValue(record?.payeeType) || 'OTHER',
    payeeId: textValue(record?.payeeId),
    payeeName: record?.payeeId ? '' : textValue(record?.paidTo),
    unitId: textValue(record?.unitId) || unit,
    bookingId: textValue(record?.bookingId),
    purchaseId: textValue(record?.purchaseId),
    refundPaymentId: textValue(record?.refundPaymentId),
    cancellationRefundId: textValue(record?.cancellationRefundId),
    expenseAccountId: textValue(record?.expenseAccountId),
    attachmentIds: asRows(record?.attachments).map((item) => textValue(item.documentId)),
  }));
  const [dirty, setDirty] = useState(false);
  useUnsavedChanges(dirty);
  const [choice, setChoice] = useState('PENDING');
  const [partial, setPartial] = useState('');
  const [payment, setPayment] = useState(() => paymentDefaults(form.incurredAt));
  const change = (patch: Partial<typeof form>) => {
    setForm((current) => ({ ...current, ...patch }));
    setDirty(true);
  };
  const changePayment = (value: PaymentFields) => {
    setPayment(value);
    setDirty(true);
  };
  const setting = useExpenseSettings(projectId);
  const selectedCategory = setting.data?.categories.find((item) => item.name === form.category);
  const kind = specialCategoryKinds.get(form.category) ?? form.kind;
  const buyback = kind === 'BUYBACK';
  const customerRefund = kind === 'CUSTOMER_REFUND';
  const supplierPayment = kind === 'SUPPLIER_PAYMENT';
  const special = buyback || customerRefund || supplierPayment;
  const resource = {
    CUSTOMER: 'customers',
    SUPPLIER: 'vendors',
    EMPLOYEE: 'expense-employees',
    AGENT: 'dealers',
  }[form.payeeType];
  const permission = { CUSTOMER: 'customers.read', AGENT: 'dealers.read' }[form.payeeType];
  const directory = useExpenseOptions(
    projectId,
    resource ?? '',
    Boolean(resource && (!permission || can(permission))),
  );
  const properties = useExpenseOptions(projectId, 'units', !special && can('inventory.read'));
  const accounts = useExpenseOptions(projectId, 'accounts', !special);
  const documents = useExpenseOptions(projectId, 'documents', can('documents.read'));
  const [uploaded, setUploaded] = useState<Row[]>([]);
  const [attachment, setAttachment] = useState('');
  const attachments = [
    ...asRows(record?.attachments).map((item) => row(item.document)),
    ...uploaded,
    ...(documents.data ?? []).filter(
      (item) =>
        !item.portalVisible &&
        !item.allProjectCustomers &&
        !item.bookingId &&
        !item.customerId &&
        !item.userId,
    ),
  ];
  const uniqueDocuments = [...new Map(attachments.map((item) => [item.id, item])).values()];
  const linkedPath = buyback
    ? 'buyback-sales'
    : customerRefund
      ? 'expense-refund-credits'
      : 'expense-supplier-balances';
  const related = useQuery({
    queryKey: ['expense-related', projectId, linkedPath, form.payeeId],
    enabled: special && !!form.payeeId,
    queryFn: ({ signal }) =>
      api<Row[]>(
        '/projects/' +
          projectId +
          '/' +
          linkedPath +
          queryString({ [supplierPayment ? 'vendorId' : 'customerId']: form.payeeId }),
        { signal },
      ),
  });
  const selectedSale = related.data?.find((item) => item.id === form.bookingId);
  const upload = useMutation({
    mutationFn: async (file: File) => {
      const data = new FormData();
      data.append('name', file.name);
      data.append('file', file);
      return api<Row>('/projects/' + projectId + '/documents', { method: 'POST', body: data });
    },
    onSuccess: (doc) => {
      setUploaded((current) => [...current, doc]);
      change({ attachmentIds: [...form.attachmentIds, textValue(doc.id)] });
      void queryClient.invalidateQueries({ queryKey: ['expense-options', projectId, 'documents'] });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  const submissionKey = useSubmissionKey();
  const save = useMutation({
    mutationFn: (draft: boolean) => {
      const payload = {
        ...form,
        attachmentIds: can('documents.read') ? form.attachmentIds : undefined,
        kind,
        draft,
        amount: moneyPayload(form.amount),
        payeeId: form.payeeId || undefined,
        payeeName: form.payeeId ? undefined : form.payeeName,
        unitId: !special && form.unitId ? form.unitId : undefined,
        bookingId: buyback ? form.bookingId : undefined,
        purchaseId: supplierPayment ? form.purchaseId : undefined,
        refundPaymentId: customerRefund ? form.refundPaymentId || undefined : undefined,
        cancellationRefundId: customerRefund ? form.cancellationRefundId || undefined : undefined,
        expenseAccountId: !special ? form.expenseAccountId || undefined : undefined,
        initialPayment:
          !draft && choice !== 'PENDING'
            ? {
                ...paymentBody(payment, setting.data),
                amount: moneyPayload(choice === 'FULL' ? form.amount : partial),
              }
            : undefined,
      };
      return api<{ voucher: { id: string } | null }>(
        '/projects/' + projectId + '/expenses' + (record?.id ? '/' + record.id : ''),
        {
          method: record?.id ? 'PATCH' : 'POST',
          body: payload,
          idempotencyKey: submissionKey({ projectId, payload }),
        },
      );
    },
    onSuccess: (data, draft) => {
      toast.success(draft ? 'Draft saved' : 'Expense posted');
      onSaved(projectId, data.voucher?.id);
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  const selectedLiability = related.data?.find(
    (item) =>
      item.id ===
      (customerRefund ? form.cancellationRefundId || form.refundPaymentId : form.purchaseId),
  );
  const ready =
    !!selectedCategory &&
    form.title.trim().length >= 2 &&
    !!form.incurredAt &&
    exactMoney(form.amount).gt(0) &&
    (!!form.payeeId || (!special && form.payeeName.trim().length >= 2)) &&
    (!buyback || !!selectedSale) &&
    (!(customerRefund || supplierPayment) || !!selectedLiability) &&
    (kind !== 'CAPITALIZED' || !!form.unitId);
  const submission = paymentBody(payment, setting.data);
  const canPost =
    ready &&
    (choice === 'PENDING' ||
      (!!submission.paymentAccountId &&
        !!payment.paidAt &&
        (!['BANK_TRANSFER', 'CHEQUE'].includes(payment.method) ||
          !!submission.transactionReference) &&
        (choice !== 'PARTIAL' ||
          (exactMoney(partial).gt(0) && exactMoney(partial).lt(exactMoney(form.amount))))));
  const busy = save.isPending || upload.isPending;

  return (
    <SideSheet
      open
      title={record ? 'Edit draft' : 'Add expense'}
      busy={busy}
      size="wide"
      onOpenChange={(open) => !open && onClose()}
      beforeClose={async () => !busy && (!dirty || (await confirmDiscard()))}
    >
      <form
        id={formId}
        className="modal-body expense-sheet"
        onSubmit={(event) => {
          event.preventDefault();
          if (canPost && !busy) save.mutate(false);
        }}
      >
        <fieldset className="expense-fields" disabled={busy}>
          <ExpenseField label="Project">
            <Select
              aria-label="Project"
              options={rowOptions(projects)}
              value={projectId}
              disabled={!!record}
              onChange={(id) => {
                setProjectId(id);
                const day = calendarDay(
                  new Date(),
                  textValue(projects.find((item) => item.id === id)?.timezone) || timezone,
                );
                setPayment(paymentDefaults(day));
                setUploaded([]);
                setAttachment('');
                change({
                  unitId: '',
                  category: '',
                  kind: 'OPERATING',
                  payeeId: '',
                  bookingId: '',
                  purchaseId: '',
                  refundPaymentId: '',
                  cancellationRefundId: '',
                  expenseAccountId: '',
                  attachmentIds: [],
                  incurredAt: day,
                });
              }}
            />
          </ExpenseField>
          <ExpenseField label="Category">
            <Select
              aria-label="Category"
              value={form.category}
              options={[
                allOption('Choose a category'),
                ...(setting.data?.categories ?? [])
                  .filter(({ name }) => name !== 'Dealer Commission')
                  .filter(({ name }) => name !== 'Customer Refund' || can('refunds.approve'))
                  .map(({ name }) => ({ value: name, label: name })),
              ]}
              onChange={(category) => {
                const party = specialCategoryKinds.get(category);
                change({
                  category,
                  kind: 'OPERATING',
                  expenseAccountId: '',
                  bookingId: '',
                  purchaseId: '',
                  refundPaymentId: '',
                  cancellationRefundId: '',
                  ...(party
                    ? {
                        payeeType: party === 'SUPPLIER_PAYMENT' ? 'SUPPLIER' : 'CUSTOMER',
                        payeeId: '',
                        payeeName: '',
                      }
                    : {}),
                });
              }}
            />
          </ExpenseField>
          <ExpenseField label="Expense title">
            <input
              required
              minLength={2}
              maxLength={200}
              value={form.title}
              onChange={(e) => change({ title: e.target.value })}
            />
          </ExpenseField>
          <ExpenseField label="Expense date">
            <input
              required
              type="date"
              max={today}
              value={form.incurredAt}
              onChange={(e) => {
                change({ incurredAt: e.target.value });
                setPayment({ ...payment, paidAt: e.target.value });
              }}
            />
          </ExpenseField>
          <ExpenseField label="Payee type">
            <Select
              aria-label="Payee type"
              options={payeeTypes}
              value={form.payeeType}
              disabled={special}
              onChange={(payeeType) => change({ payeeType, payeeId: '', payeeName: '' })}
            />
          </ExpenseField>
          {!!resource && (
            <ExpenseField label="Payee">
              <Select
                aria-label="Payee"
                value={form.payeeId}
                options={[
                  allOption(special ? 'Choose a payee' : 'Enter a name manually'),
                  ...rowOptions(directory.data),
                ]}
                onChange={(payeeId) =>
                  change({
                    payeeId,
                    payeeName: '',
                    bookingId: '',
                    purchaseId: '',
                    refundPaymentId: '',
                  })
                }
              />
            </ExpenseField>
          )}
          {!special && !form.payeeId && (
            <ExpenseField label="Payee name">
              <input
                required
                minLength={2}
                maxLength={200}
                value={form.payeeName}
                onChange={(e) => change({ payeeName: e.target.value })}
              />
            </ExpenseField>
          )}
          {!special && can('inventory.read') && (
            <ExpenseField label="Associated property">
              <Select
                aria-label="Associated property"
                value={form.unitId}
                options={[allOption('No property'), ...rowOptions(properties.data, 'number')]}
                onChange={(unitId) => change({ unitId, kind: 'OPERATING', expenseAccountId: '' })}
              />
            </ExpenseField>
          )}
          {!special && !!form.unitId && (
            <ExpenseField label="Accounting treatment">
              <Select
                aria-label="Accounting treatment"
                options={[
                  { value: 'OPERATING', label: 'Operating expense' },
                  { value: 'CAPITALIZED', label: 'Capitalized property cost' },
                ]}
                value={form.kind}
                onChange={(kind) => change({ kind, expenseAccountId: '' })}
              />
            </ExpenseField>
          )}
          {kind === 'CAPITALIZED' && (
            <ExpenseField label="Property asset account">
              <Select
                aria-label="Property asset account"
                value={form.expenseAccountId}
                options={[
                  allOption('Property inventory (default)'),
                  ...rowOptions(
                    accounts.data?.filter(
                      (account) =>
                        account.active &&
                        account.type === 'ASSET' &&
                        account.id !== setting.data?.cash?.id &&
                        !setting.data?.banks.some((bank) => bank.accountId === account.id),
                    ),
                  ),
                ]}
                onChange={(expenseAccountId) => change({ expenseAccountId })}
              />
            </ExpenseField>
          )}
          {kind === 'OPERATING' && !selectedCategory?.accountId && (
            <ExpenseField label="Expense account">
              <Select
                aria-label="Expense account"
                options={[
                  allOption('Operating expenses (default)'),
                  ...rowOptions(
                    accounts.data?.filter(
                      (account) => account.active && account.type === 'EXPENSE',
                    ),
                  ),
                ]}
                value={form.expenseAccountId}
                onChange={(expenseAccountId) => change({ expenseAccountId })}
              />
            </ExpenseField>
          )}
          {special && (
            <ExpenseField
              label={
                buyback
                  ? 'Property to buy back'
                  : customerRefund
                    ? 'Refund source'
                    : 'Supplier purchase'
              }
            >
              <Select
                aria-label={
                  buyback
                    ? 'Property to buy back'
                    : customerRefund
                      ? 'Refund source'
                      : 'Supplier purchase'
                }
                value={
                  buyback
                    ? form.bookingId
                    : customerRefund
                      ? form.cancellationRefundId || form.refundPaymentId
                      : form.purchaseId
                }
                options={[
                  allOption(related.isLoading ? 'Loading…' : 'Choose a record'),
                  ...(related.data ?? []).map((item) => ({
                    value: textValue(item.id),
                    label:
                      (buyback ? textValue(row(item.unit).number) + ' · ' : '') +
                      textValue(item.reference) +
                      (item.available ? ' · ' + textValue(item.available) + ' available' : ''),
                  })),
                ]}
                onChange={(value) => {
                  const item = related.data?.find((record) => record.id === value);
                  if (buyback) change({ bookingId: value });
                  else if (!customerRefund) change({ purchaseId: value });
                  else if (item?.source === 'CANCELLATION')
                    change({
                      cancellationRefundId: value,
                      refundPaymentId: '',
                      amount: textValue(item.available),
                    });
                  else change({ refundPaymentId: value, cancellationRefundId: '' });
                }}
              />
            </ExpenseField>
          )}
          {special && related.isSuccess && !related.data.length && (
            <p className="expense-full">No eligible records for this payee.</p>
          )}
          {selectedSale && (
            <div className="expense-full expense-sale-history">
              <strong>
                Original sale {textValue(selectedSale.reference)} ·{' '}
                <Money value={selectedSale.total} currency={currency} />
              </strong>
              {selectedSale.confirmedAt ? (
                <div>
                  Confirmed {calendarDay(new Date(textValue(selectedSale.confirmedAt)), zone)}
                </div>
              ) : null}
              <ul>
                {asRows(selectedSale.payments).map((item) => (
                  <li key={item.id}>
                    {textValue(row(item.receipt).reference) || 'Receipt pending'} ·{' '}
                    {calendarDay(new Date(textValue(item.paidAt)), zone)} ·{' '}
                    <Money value={item.amount} currency={currency} /> · {textValue(item.status)}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <ExpenseField label="Total amount">
            <MoneyInput
              required
              currency={currency}
              min="0.01"
              disabled={!!form.cancellationRefundId}
              value={form.amount}
              onValueChange={(amount) => change({ amount })}
            />
          </ExpenseField>
          <ExpenseField label="Payment">
            <Select
              aria-label="Payment"
              value={choice}
              options={[
                { value: 'PENDING', label: 'Pay later' },
                { value: 'PARTIAL', label: 'Pay part now' },
                { value: 'FULL', label: 'Pay in full' },
              ]}
              onChange={(value) => {
                setChoice(value);
                setDirty(true);
              }}
            />
          </ExpenseField>
          {choice === 'PARTIAL' && (
            <ExpenseField label="Amount to pay now">
              <MoneyInput
                required
                currency={currency}
                min="0.01"
                value={partial}
                onValueChange={setPartial}
              />
            </ExpenseField>
          )}
          {choice !== 'PENDING' && (
            <PaymentInputs
              projectId={projectId}
              value={payment}
              onChange={changePayment}
              idPrefix={formId}
              minimumDate={form.incurredAt}
            />
          )}
          <ExpenseField label="Description">
            <textarea
              maxLength={1000}
              value={form.description}
              onChange={(e) => change({ description: e.target.value })}
            />
          </ExpenseField>
          <ExpenseField label="Remarks">
            <textarea
              maxLength={1000}
              value={form.remarks}
              onChange={(e) => change({ remarks: e.target.value })}
            />
          </ExpenseField>
          {can('documents.read') && (
            <div className="expense-full expense-sheet">
              <ExpenseField label="Supporting attachments">
                <Select
                  aria-label="Supporting attachments"
                  value={attachment}
                  options={[
                    allOption('Choose a project document'),
                    ...rowOptions(
                      uniqueDocuments.filter(
                        (item) => !form.attachmentIds.includes(textValue(item.id)),
                      ),
                    ),
                  ]}
                  onChange={setAttachment}
                />
              </ExpenseField>
              <Button
                type="button"
                variant="secondary"
                disabled={!attachment || form.attachmentIds.length >= 20}
                onClick={() => {
                  change({ attachmentIds: [...form.attachmentIds, attachment] });
                  setAttachment('');
                }}
              >
                Attach document
              </Button>
              {can('documents.manage') && form.attachmentIds.length < 20 && (
                <ExpenseField label="Upload a supporting file">
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (file) upload.mutate(file);
                    }}
                  />
                </ExpenseField>
              )}
              {form.attachmentIds.map((id) => (
                <div className="expense-history-line" key={id}>
                  <span>
                    {textValue(uniqueDocuments.find((item) => item.id === id)?.name) ||
                      'Supporting document'}
                  </span>
                  <Button
                    size="small"
                    type="button"
                    variant="secondary"
                    onClick={() =>
                      change({ attachmentIds: form.attachmentIds.filter((item) => item !== id) })
                    }
                  >
                    Remove
                  </Button>
                </div>
              ))}
            </div>
          )}
        </fieldset>
        {(save.error || setting.error || directory.error || related.error) && (
          <p role="alert">
            {errorMessage(save.error || setting.error || directory.error || related.error)}
          </p>
        )}
        <SheetActions>
          <div className="form-footer">
            <ModalClose asChild>
              <Button variant="secondary" type="button">
                Cancel
              </Button>
            </ModalClose>
            <Button
              variant="secondary"
              type="button"
              disabled={!ready || busy}
              onClick={() => save.mutate(true)}
            >
              Save draft
            </Button>
            <Button type="submit" form={formId} busy={save.isPending} disabled={!canPost || busy}>
              Post expense
            </Button>
          </div>
        </SheetActions>
      </form>
    </SideSheet>
  );
}

export function ExpenseCategoryForm({
  projectId,
  categories,
  company,
  onClose,
}: {
  projectId: string;
  categories: Category[];
  company?: VoucherCompany | null;
  onClose: () => void;
}) {
  const formId = useId();
  const [draft, setDraft] = useState(() =>
    categories.filter(({ name }) => !specialCategoryKinds.has(name)),
  );
  const [original] = useState(draft);
  const [companyDraft, setCompanyDraft] = useState(
    company ?? { name: '', address: '', phone: '', email: '' },
  );
  const [originalCompany] = useState(companyDraft);
  const [expanded, setExpanded] = useState<number | null>(null);
  const accounts = useExpenseOptions(projectId, 'accounts', true);
  const mappings = rowOptions(
    accounts.data?.filter((account) => account.active && account.type === 'EXPENSE'),
  );
  const dirty = draft !== original || companyDraft !== originalCompany;
  useUnsavedChanges(dirty);
  const change = (index: number, patch: Partial<Category>) =>
    setDraft((entries) =>
      entries.map((entry, key) => (key === index ? { ...entry, ...patch } : entry)),
    );
  const save = useMutation({
    mutationFn: () =>
      api('/projects/' + projectId + '/expense-settings', {
        method: 'PATCH',
        body: {
          categories: draft.map((category) => ({ ...category, appliesTo: 'BOTH' })),
          company: companyDraft,
        },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['expense-settings', projectId] });
      toast.success('Expense categories saved');
      onClose();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  const names = draft.map(({ name }) => name.trim().toLowerCase());
  const valid =
    draft.length > 0 &&
    names.every((name) => name.length >= 2) &&
    new Set(names).size === names.length;
  return (
    <SideSheet
      open
      title="Expense categories"
      busy={save.isPending}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      beforeClose={async () => !save.isPending && (!dirty || (await confirmDiscard()))}
    >
      <form
        id={formId}
        className="modal-body expense-sheet"
        onSubmit={(event) => {
          event.preventDefault();
          if (dirty && valid && !save.isPending) save.mutate();
        }}
      >
        <fieldset className="expense-fields" disabled={save.isPending}>
          <legend>Company details on payment vouchers</legend>
          {(
            [
              ['name', 'Company name', 200],
              ['phone', 'Company phone', 100],
              ['address', 'Company address', 500],
              ['email', 'Company email', 200],
            ] as const
          ).map(([key, label, maxLength]) => (
            <ExpenseField key={key} label={label}>
              <input
                type={key === 'email' ? 'email' : 'text'}
                maxLength={maxLength}
                value={companyDraft[key]}
                onChange={(event) =>
                  setCompanyDraft({ ...companyDraft, [key]: event.target.value })
                }
              />
            </ExpenseField>
          ))}
        </fieldset>
        <div className="expense-category-list">
          {draft.map((entry, index) => (
            <div className="expense-category" key={index}>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setExpanded(expanded === index ? null : index)}
                aria-expanded={expanded === index}
              >
                {entry.name || 'New category'}
              </Button>
              {expanded === index && (
                <fieldset className="expense-fields" disabled={save.isPending}>
                  <ExpenseField label="Name">
                    <input
                      required
                      value={entry.name}
                      maxLength={100}
                      onChange={(event) => change(index, { name: event.target.value })}
                    />
                  </ExpenseField>
                  <ExpenseField label="Operating expense account">
                    <Select
                      aria-label="Operating expense account"
                      value={entry.accountId ?? ''}
                      options={[allOption('Choose at posting'), ...mappings]}
                      onChange={(value) => change(index, { accountId: value || null })}
                    />
                  </ExpenseField>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={draft.length === 1}
                    onClick={() => {
                      setDraft((entries) => entries.filter((_, key) => key !== index));
                      setExpanded(null);
                    }}
                  >
                    Remove category
                  </Button>
                </fieldset>
              )}
            </div>
          ))}
        </div>
        <Button
          type="button"
          variant="secondary"
          disabled={draft.length >= 147 || save.isPending}
          onClick={() => {
            setExpanded(draft.length);
            setDraft([...draft, { name: '', appliesTo: 'BOTH', accountId: null }]);
          }}
        >
          Add category
        </Button>
        {!valid && <p role="alert">Enter a unique name for every category.</p>}
        <SheetActions>
          <div className="form-footer">
            <ModalClose asChild>
              <Button type="button" variant="secondary">
                Cancel
              </Button>
            </ModalClose>
            <Button
              type="submit"
              form={formId}
              busy={save.isPending}
              disabled={!dirty || !valid || save.isPending}
            >
              Save categories
            </Button>
          </div>
        </SheetActions>
      </form>
    </SideSheet>
  );
}
