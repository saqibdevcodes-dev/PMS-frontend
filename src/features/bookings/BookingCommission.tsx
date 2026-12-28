import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import Decimal from 'decimal.js';
import { toast } from 'sonner';
import { api } from '../../lib/api';
import { queryClient } from '../../lib/query';
import { asRows, row, type Row } from '../../lib/types';
import { can } from '../../stores/auth';
import { Button, ErrorState, Modal } from '../../components/ui';
import { Money } from '../../components/Money';
import { MoneyInput } from '../../components/MoneyInput';
import { RelationSelect } from '../../components/RelationSelect';
import { confirmAction } from '../../components/ConfirmDialog';
import { confirmDiscard, useUnsavedChanges } from '../../hooks/use-unsaved';
import './booking-commission.css';

export function BookingCommission({
  projectId,
  bookingId,
}: {
  projectId: string;
  bookingId: string;
}) {
  const [editing, setEditing] = useState(false);
  const path = `/projects/${projectId}/bookings/${bookingId}/commission`;
  const query = useQuery({
    queryKey: ['booking-commission', projectId, bookingId],
    queryFn: () => api<Row>(path),
    enabled: can('bookings.read'),
  });
  const booking = row(query.data?.booking);
  const commission = row(query.data?.commission);
  const expense = row(commission.expense);
  const dealer = row(commission.dealer);
  const manage = can('commissions.approve') && can('finance.post');
  const review = Boolean(query.data?.needsReview);
  const keep = useMutation({
    mutationFn: () =>
      api(path + '/keep-after-cancellation', {
        method: 'POST',
        body: {
          reason:
            'Administrator approved retaining the agreed dealer commission after cancellation.',
        },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries();
      toast.success('Commission retained');
    },
  });
  return (
    <section className="booking-commission panel">
      <div className="booking-commission-heading">
        <div>
          <h4>Dealer commission</h4>
          <p>{String(dealer.name || booking.brokerName || 'No dealer assigned')}</p>
        </div>
        {manage && (booking.status !== 'CANCELLED' || (review && !expense.id)) && (
          <Button size="small" variant="secondary" onClick={() => setEditing(true)}>
            {review ? 'Review commission' : 'Set / adjust commission'}
          </Button>
        )}
      </div>
      {query.error && <ErrorState error={query.error} retry={() => void query.refetch()} />}
      <dl className="booking-commission-balances">
        <div>
          <dt>Total commission</dt>
          <dd>
            <Money value={commission.amount ?? booking.brokerageFee ?? 0} />
          </dd>
        </div>
        <div>
          <dt>Paid by voucher</dt>
          <dd>
            <Money value={query.data?.paid ?? 0} />
          </dd>
        </div>
        <div>
          <dt>Remaining payable</dt>
          <dd>
            <Money value={query.data?.remaining ?? 0} />
          </dd>
        </div>
      </dl>
      {review && (
        <p className="booking-commission-warning">
          {booking.status === 'CANCELLED'
            ? 'This booking was cancelled. Review the paid commission before approving any further payment.'
            : 'Historical commission needs review. Link an existing expense or confirm it has not already been recorded or paid.'}
        </p>
      )}
      {Boolean(expense.id) && can('finance.read') && (
        <div className="booking-commission-actions">
          <Button asChild size="small" variant="secondary">
            <Link to={`/expenses?expenseId=${expense.id}`}>View commission expense</Link>
          </Button>
          {can('finance.post') && !review && Number(query.data?.remaining) > 0 && (
            <Button asChild size="small">
              <Link to={`/expenses?expenseId=${expense.id}&pay=1`}>Pay commission</Link>
            </Button>
          )}
        </div>
      )}
      {manage && review && booking.status === 'CANCELLED' && expense.status === 'POSTED' && (
        <Button
          size="small"
          disabled={keep.isPending}
          onClick={async () => {
            if (
              await confirmAction({
                title: 'Retain dealer commission?',
                description:
                  'The agreed commission will remain a company expense despite the cancelled booking. Any unpaid balance can then be paid by voucher.',
                confirm: 'Retain commission',
                cancel: 'Cancel',
              })
            )
              keep.mutate();
          }}
        >
          Approve retaining commission
        </Button>
      )}
      {keep.error && <ErrorState error={keep.error} />}
      {editing && (
        <CommissionEditor
          projectId={projectId}
          booking={booking}
          commission={commission}
          needsReview={review}
          onClose={() => setEditing(false)}
        />
      )}
    </section>
  );
}

function CommissionEditor({
  projectId,
  booking,
  commission,
  needsReview,
  onClose,
}: {
  projectId: string;
  booking: Row;
  commission: Row;
  needsReview: boolean;
  onClose: () => void;
}) {
  const [dealerId, setDealerId] = useState(String(booking.dealerId ?? ''));
  const [amount, setAmount] = useState(String(commission.amount ?? booking.brokerageFee ?? '0'));
  const [reason, setReason] = useState('');
  const [existingExpenseId, setExistingExpenseId] = useState('');
  const [acknowledgeUnpaid, setAcknowledgeUnpaid] = useState(false);
  const dirty = Boolean(
    reason ||
    existingExpenseId ||
    acknowledgeUnpaid ||
    dealerId !== String(booking.dealerId ?? '') ||
    amount !== String(booking.brokerageFee ?? '0'),
  );
  useUnsavedChanges(dirty);
  const expenses = useQuery({
    queryKey: ['commission-reconciliation', projectId, dealerId, booking.id],
    enabled: Boolean(needsReview && dealerId),
    queryFn: () =>
      api<Row>(
        `/projects/${projectId}/bookings/${booking.id}/commission/expense-candidates?dealerId=${dealerId}`,
      ),
  });
  const save = useMutation({
    mutationFn: () =>
      api(`/projects/${projectId}/bookings/${booking.id}/commission`, {
        method: 'PATCH',
        body: {
          dealerId,
          amount: new Decimal(amount || 0).toFixed(2),
          expectedAmount: String(booking.brokerageFee ?? 0),
          expectedDealerId: booking.dealerId ?? null,
          expectedExpenseId: commission.expenseId ?? null,
          reason,
          existingExpenseId: existingExpenseId || undefined,
          acknowledgeUnpaid,
        },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries();
      toast.success('Commission saved');
      onClose();
    },
  });
  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      title={needsReview ? 'Review dealer commission' : 'Set dealer commission'}
      description="Commission is paid by the company. Customer dues remain unchanged."
      busy={save.isPending}
      beforeClose={() => !save.isPending && (!dirty || confirmDiscard())}
    >
      <form
        className="commission-editor"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <div className="form-field">
          <label htmlFor="commission-dealer">Dealer / agent</label>
          <RelationSelect
            id="commission-dealer"
            name="dealerId"
            value={dealerId}
            onChange={(id) => {
              setDealerId(id);
              setExistingExpenseId('');
            }}
          />
        </div>
        <label className="form-field">
          Agreed commission (PKR)
          <MoneyInput value={amount} min="0" required onValueChange={setAmount} />
        </label>
        {needsReview && (
          <>
            <label className="form-field">
              Existing commission expense
              <select
                value={existingExpenseId}
                onChange={(e) => {
                  const id = e.target.value;
                  setExistingExpenseId(id);
                  setAcknowledgeUnpaid(false);
                  const expense = asRows(expenses.data?.items).find((item) => item.id === id);
                  if (expense) setAmount(String(expense.amount));
                }}
              >
                <option value="">Choose an existing expense, if recorded</option>
                {asRows(expenses.data?.items).map((expense) => (
                  <option key={expense.id} value={expense.id}>
                    {String(expense.reference)} - {String(expense.amount)} PKR (
                    {String(expense.paymentStatus)})
                  </option>
                ))}
              </select>
            </label>
            {expenses.error && <ErrorState error={expenses.error} />}
            {booking.status !== 'CANCELLED' &&
              commission.status !== 'COMPLETED' &&
              !existingExpenseId && (
                <label className="commission-confirm">
                  <input
                    type="checkbox"
                    checked={acknowledgeUnpaid}
                    onChange={(e) => setAcknowledgeUnpaid(e.target.checked)}
                  />
                  I confirm this commission has not already been paid or recorded as an expense.
                </label>
              )}
          </>
        )}
        <label className="form-field">
          Reason
          <textarea
            required
            minLength={3}
            maxLength={1000}
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </label>
        {Number(row(commission.expense).paidAmount) > 0 && (
          <p className="booking-commission-warning">
            This commission has payments. Reverse incorrect payment vouchers before changing its
            amount or dealer.
          </p>
        )}
        {save.error && <ErrorState error={save.error} />}
        <div className="form-actions">
          <Button
            type="button"
            variant="secondary"
            disabled={save.isPending}
            onClick={async () => {
              if (!dirty || (await confirmDiscard())) onClose();
            }}
          >
            Cancel
          </Button>
          <Button
            disabled={
              save.isPending ||
              !dealerId ||
              (needsReview && !existingExpenseId && !acknowledgeUnpaid)
            }
          >
            Save commission
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function DealerCommissions({ detail }: { detail: Row }) {
  const paymentLabels: Record<string, string> = {
    PENDING: 'Unpaid',
    PARTIAL: 'Partially paid',
    PAID: 'Paid',
    REVERSED: 'Cancelled',
  };
  return (
    <section className="booking-commission panel">
      <div className="booking-commission-heading">
        <h4>Booking commissions</h4>
        {can('finance.read') && (
          <Button asChild size="small" variant="secondary">
            <Link
              to={`/expenses?payeeType=AGENT&payeeKey=${encodeURIComponent('AGENT:' + detail.id)}`}
            >
              View dealer expenses
            </Link>
          </Button>
        )}
      </div>
      {asRows(detail.commissions).length === 0 && <p>No booking commissions yet.</p>}
      {asRows(detail.commissions).map((item) => (
        <div className="dealer-commission-row" key={item.id}>
          <div>
            <Link to={`/bookings?record=${item.bookingId}`}>{String(item.bookingReference)}</Link>
            <small>
              {item.requiresReview
                ? 'Needs review'
                : (paymentLabels[String(item.paymentStatus)] ?? String(item.paymentStatus))}
            </small>
          </div>
          <div>
            <Money value={item.amount} />
            <small>
              Paid: <Money value={item.paid} /> · Remaining: <Money value={item.remaining} />
            </small>
          </div>
          {Boolean(item.expenseId) && can('finance.read') && (
            <Button asChild size="small" variant="secondary">
              <Link
                to={`/expenses?expenseId=${item.expenseId}${Number(item.remaining) > 0 && !item.requiresReview && can('finance.post') ? '&pay=1' : ''}`}
              >
                {Number(item.remaining) > 0 && !item.requiresReview && can('finance.post')
                  ? 'Pay commission'
                  : 'View expense'}
              </Link>
            </Button>
          )}
        </div>
      ))}
    </section>
  );
}
