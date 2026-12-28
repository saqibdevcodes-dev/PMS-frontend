import { useId, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, queryString } from '../../lib/api';
import { errorMessage } from '../../lib/error-messages';
import { exactMoney, moneyPayload } from '../../lib/exact-money';
import { calendarDay } from '../../lib/format';
import { allPages } from '../../lib/pages';
import { asRows, row, type Row } from '../../lib/types';
import { print, saveBlob } from '../../platform/adapter';
import { can } from '../../stores/auth';
import { confirmDiscard, useUnsavedChanges } from '../../hooks/use-unsaved';
import { Money } from '../../components/Money';
import { MoneyInput } from '../../components/MoneyInput';
import { Select } from '../../components/Select';
import { SignatureFooter } from '../../components/SignatureFooter';
import {
  Button,
  ErrorState,
  ModalClose,
  SheetActions,
  SideSheet,
  Skeleton,
} from '../../components/ui';
import {
  ExpenseField,
  PaymentInputs,
  paymentBody,
  paymentDefaults,
  textValue,
  useSubmissionKey,
} from './ExpenseForms';
import { allOption, useExpenseSettings } from './expense-options';
import '../resources/journal-voucher.css';

export function VoucherForm({
  projectId,
  seed,
  currency,
  timezone,
  onClose,
  onSaved,
}: {
  projectId: string;
  seed: Row;
  currency: string;
  timezone: string;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const formId = useId();
  const [amounts, setAmounts] = useState<Record<string, string>>({
    [textValue(seed.id)]: textValue(seed.outstanding),
  });
  const [payment, setPayment] = useState(() => paymentDefaults(calendarDay(new Date(), timezone)));
  const [initialDraft] = useState(() => JSON.stringify({ amounts, payment }));
  const [add, setAdd] = useState('');
  const settings = useExpenseSettings(projectId);
  const candidates = useQuery({
    queryKey: ['voucher-candidates', projectId, seed.payeeKey],
    queryFn: ({ signal }) =>
      allPages<Row>(
        '/projects/' +
          projectId +
          '/expenses' +
          queryString({ payeeKey: seed.payeeKey, status: 'POSTED' }),
        signal,
      ),
  });
  const available = [
    ...new Map([seed, ...(candidates.data ?? [])].map((item) => [item.id, item])).values(),
  ].filter(
    (item) => exactMoney(item.outstanding).gt(0) && !row(item.dealerCommission).requiresReview,
  );
  const selected = available.filter((item) => item.id && item.id in amounts);
  const total = selected.reduce(
    (value, item) => value.plus(exactMoney(amounts[item.id!])),
    exactMoney(0),
  );
  const fields = paymentBody(payment, settings.data);
  const submissionKey = useSubmissionKey();
  const save = useMutation({
    mutationFn: () => {
      const body = {
        ...fields,
        allocations: selected.map((item) => ({
          expenseId: item.id,
          amount: moneyPayload(amounts[item.id!]),
        })),
      };
      return api<{ id: string }>('/projects/' + projectId + '/payment-vouchers', {
        method: 'POST',
        body,
        idempotencyKey: submissionKey(body),
      });
    },
    onSuccess: (voucher) => {
      toast.success('Payment voucher issued');
      onSaved(voucher.id);
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  const ready =
    !!fields.paymentAccountId &&
    !!payment.paidAt &&
    !!selected.length &&
    selected.every(
      (item) =>
        exactMoney(amounts[item.id!]).gt(0) &&
        exactMoney(amounts[item.id!]).lte(exactMoney(item.outstanding)),
    ) &&
    (!['BANK_TRANSFER', 'CHEQUE'].includes(payment.method) || !!fields.transactionReference);
  const dirty = !save.isSuccess && JSON.stringify({ amounts, payment }) !== initialDraft;
  useUnsavedChanges(dirty);
  const minDate = selected.reduce((day, item) => {
    const incurredAt = calendarDay(new Date(textValue(item.incurredAt)), timezone);
    return incurredAt > day ? incurredAt : day;
  }, '');
  return (
    <SideSheet
      open
      size="wide"
      title="Generate payment voucher"
      description={textValue(seed.paidTo ?? row(seed.vendor).name)}
      onOpenChange={(open) => !open && !save.isPending && onClose()}
      busy={save.isPending}
      beforeClose={async () => !save.isPending && (!dirty || (await confirmDiscard()))}
    >
      <form
        className="modal-body expense-sheet"
        id={formId}
        onSubmit={(event) => {
          event.preventDefault();
          if (ready && !save.isPending) save.mutate();
        }}
      >
        {selected.map((item) => (
          <div className="expense-allocation" key={item.id}>
            <div>
              <strong>
                {textValue(item.reference)} · {textValue(item.title ?? item.description)}
              </strong>
              <div>
                Outstanding <Money value={item.outstanding} currency={currency} />
              </div>
            </div>
            <ExpenseField label="Amount to pay">
              <MoneyInput
                required
                min="0.01"
                max={textValue(item.outstanding)}
                currency={currency}
                value={amounts[item.id!]!}
                onValueChange={(value) => setAmounts({ ...amounts, [item.id!]: value })}
              />
            </ExpenseField>
            <Button
              type="button"
              variant="secondary"
              disabled={selected.length <= 1 || save.isPending}
              size="small"
              onClick={() => {
                setAmounts((current) =>
                  Object.fromEntries(Object.entries(current).filter(([id]) => id !== item.id)),
                );
              }}
            >
              Remove
            </Button>
          </div>
        ))}
        <div className="expense-allocation">
          <ExpenseField label="Add another expense for this payee">
            <Select
              aria-label="Add another expense for this payee"
              value={add}
              onChange={setAdd}
              options={[
                allOption('Choose an outstanding expense'),
                ...available
                  .filter((item) => item.id && !(item.id in amounts))
                  .map((item) => ({
                    value: item.id!,
                    label:
                      textValue(item.reference) + ' · ' + textValue(item.title ?? item.description),
                  })),
              ]}
            />
          </ExpenseField>
          <Button
            type="button"
            variant="secondary"
            disabled={!add || selected.length >= 50 || save.isPending}
            onClick={() => {
              const item = available.find((entry) => entry.id === add);
              if (item) setAmounts({ ...amounts, [add]: textValue(item.outstanding) });
              setAdd('');
            }}
          >
            Add expense
          </Button>
        </div>
        <fieldset className="expense-fields" disabled={save.isPending}>
          <PaymentInputs
            projectId={projectId}
            value={payment}
            onChange={setPayment}
            idPrefix={formId}
            minimumDate={minDate}
          />
          <ExpenseField label="Received by">
            <input
              maxLength={200}
              value={payment.receivedBy}
              onChange={(e) => setPayment({ ...payment, receivedBy: e.target.value })}
            />
          </ExpenseField>
          <ExpenseField label="Voucher remarks">
            <textarea
              maxLength={1000}
              value={payment.remarks}
              onChange={(e) => setPayment({ ...payment, remarks: e.target.value })}
            />
          </ExpenseField>
        </fieldset>
        <strong>
          Current payment <Money value={total} currency={currency} />
        </strong>
        {(save.error || candidates.error) && (
          <p role="alert">{errorMessage(save.error || candidates.error)}</p>
        )}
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
              disabled={!ready || save.isPending}
              busy={save.isPending}
            >
              Post payment
            </Button>
          </div>
        </SheetActions>
      </form>
    </SideSheet>
  );
}

export function VoucherView({
  projectId,
  id,
  onClose,
  onChanged,
}: {
  projectId: string;
  id: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [reversing, setReversing] = useState(false);
  const [reason, setReason] = useState('');
  const path = '/projects/' + projectId + '/payment-vouchers/' + id;
  const query = useQuery({
    queryKey: ['payment-voucher', projectId, id],
    queryFn: ({ signal }) => api<Row>(path, { signal }),
  });
  const voucher = query.data;
  const company = row(voucher?.company);
  const currency = textValue(company.currency) || 'PKR';
  const allocations = asRows(voucher?.allocations);
  const total = allocations.reduce(
    (sum, item) => sum.plus(exactMoney(row(item.expense).amount)),
    exactMoney(0),
  );
  const previous = allocations.reduce(
    (sum, item) => sum.plus(exactMoney(item.priorPaid)),
    exactMoney(0),
  );
  const balance = total.minus(previous).minus(exactMoney(voucher?.amount));
  const reverse = useMutation({
    mutationFn: () => api(path + '/reverse', { method: 'POST', body: { reason } }),
    onSuccess: () => {
      toast.success('Voucher reversed');
      setReversing(false);
      onChanged();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  const download = useMutation({
    mutationFn: async () =>
      saveBlob(
        await api<Blob>(path + '/pdf', { responseType: 'blob' }),
        textValue(voucher?.reference) + '.pdf',
      ),
    onError: (error) => toast.error(errorMessage(error)),
  });
  return (
    <SideSheet
      open
      size="extra-wide"
      title="Payment voucher"
      onOpenChange={(open) => !open && onClose()}
      busy={reverse.isPending}
    >
      {query.isLoading ? (
        <Skeleton />
      ) : query.error ? (
        <ErrorState error={query.error} />
      ) : (
        voucher && (
          <>
            <article className="modal-body printable-receipt journal-voucher-container expense-sheet">
              <header className="voucher-header">
                <div>
                  <h2>{textValue(company.name)}</h2>
                  <p>
                    {[company.address, company.phone, company.email].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <div className="voucher-meta-box">
                  <strong>{textValue(voucher.reference)}</strong>
                  <div>
                    {calendarDay(
                      new Date(textValue(voucher.paidAt)),
                      textValue(company.timezone) || 'Asia/Karachi',
                    )}
                  </div>
                </div>
              </header>
              <dl className="expense-detail">
                <div>
                  <dt>Project</dt>
                  <dd>{textValue(company.projectName ?? company.name)}</dd>
                </div>
                <div>
                  <dt>Payee</dt>
                  <dd>
                    {textValue(voucher.payeeName)} · {textValue(voucher.payeeType).toLowerCase()}
                  </dd>
                </div>
                {voucher.payeeDetails ? (
                  <div>
                    <dt>Payee details</dt>
                    <dd>{textValue(voucher.payeeDetails)}</dd>
                  </div>
                ) : null}
                <div>
                  <dt>Payment method</dt>
                  <dd>
                    {textValue(voucher.method).replaceAll('_', ' ').toLowerCase()} ·{' '}
                    {textValue(row(voucher.paymentAccount).name)}
                  </dd>
                </div>
                {voucher.transactionReference ? (
                  <div>
                    <dt>Payment reference</dt>
                    <dd>{textValue(voucher.transactionReference)}</dd>
                  </div>
                ) : null}
              </dl>
              {voucher.status === 'REVERSED' && (
                <p className="voucher-reversal-alert">
                  Reversed by {textValue(row(voucher.reversal).reference)} ·{' '}
                  {textValue(row(voucher.reversal).description)}
                </p>
              )}
              <div className="voucher-table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Expense</th>
                      <th>Total payable</th>
                      <th>Previously paid</th>
                      <th>Current payment</th>
                      <th>Remaining</th>
                    </tr>
                  </thead>
                  <tbody>
                    {allocations.map((item) => {
                      const expense = row(item.expense);
                      return (
                        <tr key={textValue(expense.id)}>
                          <td>
                            {textValue(expense.reference)} · {textValue(expense.title)}
                          </td>
                          {[
                            expense.amount,
                            item.priorPaid,
                            item.amount,
                            exactMoney(expense.amount)
                              .minus(exactMoney(item.priorPaid))
                              .minus(exactMoney(item.amount)),
                          ].map((value, index) => (
                            <td key={index} className="numeric-cell">
                              <Money value={value} currency={currency} />
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th>Total</th>
                      {[total, previous, voucher.amount, balance].map((value, index) => (
                        <th key={index} className="numeric-cell">
                          <Money value={value} currency={currency} />
                        </th>
                      ))}
                    </tr>
                  </tfoot>
                </table>
              </div>
              <p>{textValue(voucher.amountInWords)}</p>
              {voucher.remarks ? <p>{textValue(voucher.remarks)}</p> : null}
              <p>
                Prepared by {textValue(voucher.preparedBy)} · Approved by{' '}
                {textValue(voucher.approvedBy)}
                {voucher.receivedBy ? ' · Received by ' + textValue(voucher.receivedBy) : ''}
              </p>
              <SignatureFooter
                labels={['Prepared By', 'Approved By', 'Received By', 'Authorized Signature']}
              />
            </article>
            {reversing && (
              <div className="modal-body">
                <ExpenseField label="Reason for reversal">
                  <textarea
                    value={reason}
                    maxLength={1000}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </ExpenseField>
              </div>
            )}
            <SheetActions>
              <div className="form-footer">
                <Button variant="secondary" onClick={() => void print()}>
                  Print voucher
                </Button>
                <Button
                  variant="secondary"
                  busy={download.isPending}
                  onClick={() => download.mutate()}
                >
                  Download PDF
                </Button>
                {voucher.status === 'POSTED' && can('finance.reverse') && (
                  <Button
                    variant="danger"
                    busy={reverse.isPending}
                    disabled={reversing && reason.trim().length < 3}
                    onClick={() => (reversing ? reverse.mutate() : setReversing(true))}
                  >
                    {reversing ? 'Confirm reversal' : 'Reverse voucher'}
                  </Button>
                )}
              </div>
            </SheetActions>
          </>
        )
      )}
    </SideSheet>
  );
}
