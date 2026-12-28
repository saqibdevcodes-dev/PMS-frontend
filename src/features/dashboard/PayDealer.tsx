import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, queryString } from '../../lib/api';
import { queryClient } from '../../lib/query';
import { row, type Page, type Row } from '../../lib/types';
import { money } from '../../lib/format';
import { usePreferences } from '../../stores/preferences';
import { Button, ErrorState, Modal } from '../../components/ui';
import { SearchSelect } from '../../components/SearchSelect';
import { VoucherForm, VoucherView } from '../expenses/PaymentVouchers';
import '../expenses/property-expenses.css';
import './pay-dealer.css';

export default function PayDealer({
  projectId,
  onClose,
}: {
  projectId: string;
  onClose: () => void;
}) {
  const currency = usePreferences((state) => state.currency);
  const timezone = usePreferences((state) => state.timezone);
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const [page, setPage] = useState(1);
  const [expense, setExpense] = useState<Row>();
  const [voucherId, setVoucherId] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => {
      setTerm(search.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);
  const dealers = useQuery({
    queryKey: ['dealer-payables', projectId, term, page],
    enabled: !expense && !voucherId,
    queryFn: ({ signal }) =>
      api<Page<Row>>(
        `/projects/${projectId}/dealer-payables` + queryString({ search: term, page, limit: 20 }),
        { signal },
      ),
  });
  if (voucherId)
    return (
      <VoucherView
        projectId={projectId}
        id={voucherId}
        onClose={onClose}
        onChanged={() => {
          void queryClient.invalidateQueries();
        }}
      />
    );
  if (expense)
    return (
      <VoucherForm
        projectId={projectId}
        seed={expense}
        currency={currency}
        timezone={timezone}
        onClose={onClose}
        onSaved={(id) => {
          void queryClient.invalidateQueries();
          setVoucherId(id);
        }}
      />
    );
  const items = dealers.data?.items ?? [];
  return (
    <Modal
      open
      title="Pay Dealer"
      description="Choose a dealer to open the payment voucher for their outstanding commission."
      onOpenChange={(open) => !open && onClose()}
    >
      <div className="pay-dealer-picker">
        <div className="form-field">
          <label htmlFor="dashboard-pay-dealer">Dealer / agent</label>
          <SearchSelect
            id="dashboard-pay-dealer"
            value=""
            options={items.map((dealer) => ({
              value: String(dealer.id),
              label: String(dealer.name),
              sublabel: [
                dealer.phone,
                money(dealer.outstanding, currency) + ' outstanding',
                String(dealer.expenseCount) +
                  (Number(dealer.expenseCount) === 1
                    ? ' unpaid commission'
                    : ' unpaid commissions'),
              ]
                .filter(Boolean)
                .join(' · '),
            }))}
            onChange={(id) => {
              const selected = items.find((dealer) => dealer.id === id);
              if (selected?.expense) setExpense(row(selected.expense));
            }}
            search={search}
            onSearch={setSearch}
            loading={dealers.isFetching || search.trim() !== term}
            error={dealers.isError}
            onRetry={() => void dealers.refetch()}
            placeholder="Select a dealer to pay"
            searchLabel="Search dealer name or phone"
            clearable={false}
            footer={
              (dealers.data?.pagination.totalPages ?? 1) > 1 ? (
                <div className="pay-dealer-pagination">
                  <Button
                    type="button"
                    size="small"
                    variant="ghost"
                    disabled={page === 1 || dealers.isFetching}
                    onClick={() => setPage(page - 1)}
                  >
                    Previous
                  </Button>
                  <span>
                    Page {page} of {dealers.data?.pagination.totalPages}
                  </span>
                  <Button
                    type="button"
                    size="small"
                    variant="ghost"
                    disabled={
                      page >= (dealers.data?.pagination.totalPages ?? 1) || dealers.isFetching
                    }
                    onClick={() => setPage(page + 1)}
                  >
                    Next
                  </Button>
                </div>
              ) : undefined
            }
          />
        </div>
        {dealers.error && <ErrorState error={dealers.error} retry={() => void dealers.refetch()} />}
        {dealers.isSuccess && !items.length && (
          <p className="pay-dealer-empty">
            {term
              ? 'No payable dealers match your search.'
              : 'There are no unpaid dealer commissions ready for payment.'}
          </p>
        )}
        <p className="pay-dealer-help">
          The oldest unpaid commission is selected first. You can add more expenses in the voucher.
          Commissions awaiting review are excluded.
        </p>
        <div className="form-actions">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </div>
    </Modal>
  );
}
