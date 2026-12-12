import { useId, useRef, useState, type ReactNode } from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { calendarDay } from '../../lib/format';
import { api } from '../../lib/api';
import { errorMessage } from '../../lib/error-messages';
import { exactMoney, moneyPayload } from '../../lib/exact-money';
import { queryClient } from '../../lib/query';
import { type Row } from '../../lib/types';
import { can } from '../../stores/auth';
import { confirmDiscard, useUnsavedChanges } from '../../hooks/use-unsaved';
import { MoneyInput } from '../../components/MoneyInput';
import { Select } from '../../components/Select';
import { Button, ModalClose, SheetActions, SideSheet } from '../../components/ui';
import {
  allOption,
  expenseTypes,
  paymentMethods,
  rowOptions,
  useExpenseOptions,
  useExpenseSettings,
  type Category,
} from './expense-options';

export function ExpenseField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="form-field">
      <span>{label}</span>
      {children}
    </label>
  );
}

type ExpenseFormProps = {
  project: string;
  unit: string;
  projects: Row[];
  timezone: string;
  onClose: () => void;
  onSaved: (projectId: string) => void;
};

export function ExpenseForm({
  project,
  unit,
  projects,
  timezone,
  onClose,
  onSaved,
}: ExpenseFormProps) {
  const formId = useId();
  const [projectId, setProjectId] = useState(project);
  const selectedProject = projects.find((entry) => entry.id === projectId);
  const zone = (id: string) =>
    String(projects.find((entry) => entry.id === id)?.timezone ?? timezone);
  const [original] = useState(() => ({
    expenseType: unit ? 'PROPERTY' : 'GENERAL',
    unitId: unit,
    category: '',
    amount: '',
    incurredAt: calendarDay(new Date(), zone(project)),
    method: 'CASH',
    paymentAccountId: '',
    expenseAccountId: '',
    treatment: 'OPERATING',
    description: '',
    paidTo: '',
    vendorId: '',
    documentId: '',
    transactionReference: '',
  }));
  const [form, setForm] = useState(original);
  const [advanced, setAdvanced] = useState(false);
  const dirty = projectId !== project || form !== original;
  useUnsavedChanges(dirty);
  const previousAttempt = useRef<{ payload: string; key: string } | undefined>(undefined);
  const setting = useExpenseSettings(projectId);
  const properties = useExpenseOptions(projectId, 'units', form.expenseType === 'PROPERTY');
  const accounts = useExpenseOptions(projectId, 'accounts', true);
  const suppliers = useExpenseOptions(projectId, 'vendors', advanced && can('finance.read'));
  const documents = useExpenseOptions(projectId, 'documents', advanced && can('documents.read'));
  const categories =
    setting.data?.categories.filter(
      (entry) => entry.appliesTo === 'BOTH' || entry.appliesTo === form.expenseType,
    ) ?? [];
  const selectedCategory = categories.find(({ name }) => name === form.category);
  const mapped = form.treatment === 'OPERATING' ? selectedCategory?.accountId : null;
  const banks =
    setting.data?.banks.map(({ accountId, name }) => ({ value: accountId, label: name })) ?? [];
  const cash = setting.data?.cash;
  const paymentOptions =
    form.method === 'OTHER' && cash ? [{ value: cash.id, label: cash.name }, ...banks] : banks;
  const expenseAccounts = (accounts.data ?? []).filter(
    (account) =>
      account.active &&
      (form.treatment === 'OPERATING'
        ? account.type === 'EXPENSE'
        : account.type === 'ASSET' &&
          account.id !== cash?.id &&
          !banks.some(({ value }) => value === account.id)),
  );
  const expenseAccountId =
    mapped || form.expenseAccountId || (expenseAccounts.length === 1 ? expenseAccounts[0]?.id : '');
  const paymentAccountId =
    form.method === 'CASH'
      ? cash?.id
      : form.paymentAccountId || (paymentOptions.length === 1 ? paymentOptions[0]?.value : '');
  const change = (patch: Partial<typeof form>) => setForm((current) => ({ ...current, ...patch }));
  const save = useMutation({
    mutationFn: () => {
      const body = {
        ...form,
        amount: moneyPayload(form.amount),
        expenseAccountId: expenseAccountId || undefined,
        paymentAccountId,
        unitId: form.unitId || null,
        vendorId: form.vendorId || null,
        documentId: form.documentId || null,
        paidTo: form.paidTo.trim() || null,
        transactionReference: form.transactionReference.trim() || null,
      };
      const payload = JSON.stringify({ projectId, body });
      if (previousAttempt.current?.payload !== payload)
        previousAttempt.current = { payload, key: crypto.randomUUID() };
      return api('/projects/' + projectId + '/expenses', {
        method: 'POST',
        body,
        idempotencyKey: previousAttempt.current.key,
      });
    },
    onSuccess: () => {
      toast.success('Expense posted');
      onSaved(projectId);
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  const ready =
    projectId &&
    selectedCategory &&
    accounts.isSuccess &&
    paymentAccountId &&
    (expenseAccountId || (form.treatment === 'OPERATING' && expenseAccounts.length === 0)) &&
    form.incurredAt &&
    form.description.trim().length >= 3 &&
    exactMoney(form.amount).gt(0) &&
    (form.expenseType === 'GENERAL' || properties.data?.some((entry) => entry.id === form.unitId));

  return (
    <SideSheet
      open
      title="Add expense"
      description="Record an expense paid from this project’s cash or bank account."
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
          if (ready && !save.isPending) save.mutate();
        }}
      >
        <fieldset className="expense-fields" disabled={save.isPending}>
          <ExpenseField label="Project">
            <Select
              aria-label="Project"
              value={projectId}
              options={rowOptions(projects)}
              onChange={(id) => {
                setProjectId(id);
                setForm({
                  ...original,
                  expenseType: form.expenseType,
                  unitId: '',
                  amount: form.amount,
                  description: form.description,
                  paidTo: form.paidTo,
                  incurredAt: calendarDay(new Date(), zone(id)),
                });
              }}
            />
          </ExpenseField>
          <ExpenseField label="Expense type">
            <Select
              aria-label="Expense type"
              options={expenseTypes}
              value={form.expenseType}
              onChange={(expenseType) =>
                change({
                  expenseType,
                  unitId: '',
                  category: '',
                  treatment: 'OPERATING',
                  expenseAccountId: '',
                })
              }
            />
          </ExpenseField>
          {form.expenseType === 'PROPERTY' && (
            <ExpenseField label="Property">
              <Select
                aria-label="Property"
                value={form.unitId}
                onChange={(unitId) => change({ unitId })}
                options={[allOption('Choose a property'), ...rowOptions(properties.data, 'number')]}
              />
            </ExpenseField>
          )}
          <ExpenseField label="Category">
            <Select
              aria-label="Category"
              value={form.category}
              onChange={(category) => change({ category, expenseAccountId: '' })}
              options={[
                allOption('Choose a category'),
                ...categories.map(({ name }) => ({ value: name, label: name })),
              ]}
            />
          </ExpenseField>
          <ExpenseField label="Amount">
            <MoneyInput
              required
              currency={String(selectedProject?.currency ?? 'PKR')}
              value={form.amount}
              min="0.01"
              onValueChange={(amount) => change({ amount })}
            />
          </ExpenseField>
          <ExpenseField label="Expense date">
            <input
              type="date"
              required
              value={form.incurredAt}
              onChange={(event) => change({ incurredAt: event.target.value })}
            />
          </ExpenseField>
          <ExpenseField label="Payment method">
            <Select
              aria-label="Payment method"
              options={paymentMethods}
              value={form.method}
              onChange={(method) => change({ method, paymentAccountId: '' })}
            />
          </ExpenseField>
          {form.method !== 'CASH' && (
            <ExpenseField label="Payment account">
              <Select
                aria-label="Payment account"
                value={paymentAccountId ?? ''}
                onChange={(paymentAccountId) => change({ paymentAccountId })}
                options={[allOption('Choose an account'), ...paymentOptions]}
              />
            </ExpenseField>
          )}
          {selectedCategory &&
            !mapped &&
            (form.treatment === 'CAPITALIZED' || expenseAccounts.length > 1) && (
              <ExpenseField
                label={
                  form.treatment === 'OPERATING' ? 'Expense account' : 'Property asset account'
                }
              >
                <Select
                  aria-label="Expense account"
                  value={expenseAccountId ?? ''}
                  onChange={(expenseAccountId) => change({ expenseAccountId })}
                  options={[
                    allOption('Choose an account'),
                    ...expenseAccounts.map((record) => ({
                      value: String(record.id),
                      label: [record.code, record.name].filter(Boolean).join(' · '),
                    })),
                  ]}
                />
              </ExpenseField>
            )}
          <ExpenseField label="Paid to (optional)">
            <input
              value={form.paidTo}
              maxLength={200}
              onChange={(event) => change({ paidTo: event.target.value })}
            />
          </ExpenseField>
          <div className="expense-full">
            <ExpenseField label="Description">
              <textarea
                value={form.description}
                required
                minLength={3}
                maxLength={1000}
                onChange={(event) => change({ description: event.target.value })}
              />
            </ExpenseField>
          </div>
          <div className="expense-full">
            <Button
              type="button"
              variant="secondary"
              aria-expanded={advanced}
              onClick={() => setAdvanced(!advanced)}
            >
              {advanced ? 'Hide additional details' : 'Additional details'}
            </Button>
          </div>
          {advanced && (
            <>
              {form.expenseType === 'PROPERTY' && (
                <ExpenseField label="Accounting treatment">
                  <Select
                    aria-label="Accounting treatment"
                    value={form.treatment}
                    onChange={(treatment) => change({ treatment, expenseAccountId: '' })}
                    options={[
                      { value: 'OPERATING', label: 'Operating expense' },
                      { value: 'CAPITALIZED', label: 'Capitalized property cost' },
                    ]}
                  />
                </ExpenseField>
              )}
              {can('finance.read') && (
                <ExpenseField label="Supplier (optional)">
                  <Select
                    aria-label="Supplier"
                    value={form.vendorId}
                    onChange={(vendorId) => change({ vendorId })}
                    options={[allOption('No supplier'), ...rowOptions(suppliers.data)]}
                  />
                </ExpenseField>
              )}
              {can('documents.read') && (
                <ExpenseField label="Supporting document (optional)">
                  <Select
                    aria-label="Supporting document"
                    value={form.documentId}
                    onChange={(documentId) => change({ documentId })}
                    options={[
                      allOption('No document'),
                      ...(documents.data ?? [])
                        .filter(
                          (entry) =>
                            !entry.portalVisible &&
                            !entry.allProjectCustomers &&
                            !entry.customerId &&
                            !entry.bookingId &&
                            !entry.userId,
                        )
                        .map((entry) => ({
                          value: String(entry.id),
                          label: String(
                            entry.title ?? entry.name ?? entry.originalName ?? entry.id,
                          ),
                        })),
                    ]}
                  />
                </ExpenseField>
              )}
              <ExpenseField label="Payment reference (optional)">
                <input
                  value={form.transactionReference}
                  maxLength={200}
                  onChange={(event) => change({ transactionReference: event.target.value })}
                />
              </ExpenseField>
            </>
          )}
        </fieldset>
        {(setting.error ||
          accounts.error ||
          (form.expenseType === 'PROPERTY' && properties.error)) && (
          <p role="alert">{errorMessage(setting.error || accounts.error || properties.error)}</p>
        )}
        {setting.data && form.method === 'CASH' && !cash && (
          <p role="alert">Configure the project’s cash account before recording a cash expense.</p>
        )}
        {save.error && <p role="alert">{errorMessage(save.error)}</p>}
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
              disabled={!ready || save.isPending}
            >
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
  onClose,
}: {
  projectId: string;
  categories: Category[];
  onClose: () => void;
}) {
  const formId = useId();
  const [draft, setDraft] = useState(categories);
  const [expanded, setExpanded] = useState<number | null>(null);
  const accounts = useExpenseOptions(projectId, 'accounts', true);
  const mappings = rowOptions(
    accounts.data?.filter((account) => account.active && account.type === 'EXPENSE'),
  );
  const dirty = draft !== categories;
  useUnsavedChanges(dirty);
  const change = (index: number, patch: Partial<Category>) =>
    setDraft((entries) =>
      entries.map((entry, key) => (key === index ? { ...entry, ...patch } : entry)),
    );
  const save = useMutation({
    mutationFn: () =>
      api('/projects/' + projectId + '/expense-settings', {
        method: 'PATCH',
        body: { categories: draft },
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
                  <ExpenseField label="Applies to">
                    <Select
                      aria-label="Applies to"
                      value={entry.appliesTo}
                      options={[{ value: 'BOTH', label: 'Both expense types' }, ...expenseTypes]}
                      onChange={(value) =>
                        change(index, { appliesTo: value as Category['appliesTo'] })
                      }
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
          disabled={draft.length >= 100 || save.isPending}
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
