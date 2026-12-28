import { Money } from '../../components/Money';
import { t, useLocale } from '../../lib/i18n';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowUpRight, FileText, Printer, RotateCcw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api, queryString } from '../../lib/api';
import { errorMessage } from '../../lib/error-messages';
import { operations, resolvePath, operation, projectRoot } from '../../lib/contract';
import { asRows, row, type Row, type Operation } from '../../lib/types';
import { labelOf, humanize, installmentLabel } from '../../lib/format';
import { can } from '../../stores/auth';
import { usePreferences } from '../../stores/preferences';
import { type Resource, resourcePath, actionsFor, actionTitle } from './catalog';
import { Button, SideSheet, Skeleton, ErrorState } from '../../components/ui';
import { createOperation } from '../../lib/navigation';
import { DataTable, DisplayValue } from '../../components/DataTable';
import { Receipt } from './Receipt';
import { JournalVoucher } from './JournalVoucher';
import { OwnershipCasePrint, type OwnershipCaseKind } from './OwnershipCasePrint';
import { OperationDialog } from '../../components/OperationDialog';
import CustomerAccess from '../portal/CustomerAccess';
import { PortfolioLinks, PaymentStatus } from './Portfolio';
import { VerificationSummary } from '../../components/OwnershipVerification';
import { PropertyFileModal } from '../bookings/PropertyFileModal';
import { BookingCommission, DealerCommissions } from '../bookings/BookingCommission';
import { PropertyPurchaseWizard } from './PropertyPurchaseWizard';
import { DeleteWithPasswordModal } from '../../components/DeleteWithPasswordModal';
import { UnassignPropertyModal } from '../bookings/UnassignPropertyModal';
import {
  PropertyFinancialSummary,
  PropertySellingCosts,
  SupplierStatement,
} from './AccountingSummaries';
import { SellingExpenses, type SellingExpenseItem } from '../../components/SellingExpenses';
import '../portal/portal.css';
const hidden = new Set([
  'id',
  'updatedAt',
  'createdBy',
  'approvedBy',
  'receivedBy',
  'verifiedBy',
  'requestedBy',
  'reservationMinutes',
  'graceDays',
  'dealerId',
  'reservationId',
  'ndcId',
  'planVersionId',
  'paymentTerms',
  'projectId',
  'passwordHash',
  'identityEncrypted',
  'identityHash',
  'pushToken',
  'hash',
  'key',
  'resultKey',
  'createdTransaction',
  'bookings',
  'paymentStatus',
  'sellingExpenseItems',
  'sellingExpensesTotal',
]);
export default function RecordDetail({
  resource,
  record,
  onClose,
}: {
  resource: Resource;
  record: Row;
  onClose: () => void;
}) {
  useLocale();
  const projectId = usePreferences((s) => s.projectId);
  const [tab, setTab] = useState('overview');
  const [receipt, setReceipt] = useState(false);
  const [voucher, setVoucher] = useState(false);
  const [printOwnership, setPrintOwnership] = useState(false);
  const [propertyFile, setPropertyFile] = useState(false);
  const [unassignOpen, setUnassignOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [action, setAction] = useState<{
    operation: Operation;
    title: string;
    record?: Row;
  } | null>(null);
  const [identity, setIdentity] = useState<string>();
  const path = resourcePath(resource) + '/{id}';
  const hasDetail = operations.some((o) => o.path === path && o.method === 'get');
  const query = useQuery({
    queryKey: ['detail', projectId, resource.slug, record.id],
    enabled: hasDetail && !!record.id,
    ...(resource.slug === 'customers'
      ? { refetchOnWindowFocus: 'always' as const, refetchOnMount: 'always' as const }
      : {}),
    queryFn: ({ signal }) => api<Row>(resolvePath(path, { id: record.id! }), { signal }),
  });
  const detail = query.data ?? record;
  const detailReference =
    resource.slug === 'bookings' || resource.slug === 'property-purchases'
      ? String(detail.reference ?? '')
      : '';
  const detailTitle = labelOf(detail);
  const photos = Array.isArray(detail.photoIds)
    ? detail.photoIds
    : detail.photoId && ['projects', 'inventory'].includes(resource.slug)
      ? [detail.photoId]
      : [];
  const collections = Object.entries(detail).filter(
    ([key, value]) =>
      key !== 'photoIds' &&
      !(resource.slug === 'dealers' && key === 'commissions') &&
      Array.isArray(value) &&
      value.length &&
      !hidden.has(key),
  );
  const position = row(detail.position);
  return (
    <>
      <SideSheet
        size="extra-wide"
        open
        onOpenChange={(v) => !v && onClose()}
        title={detailTitle}
        description={`${t('{resource} / Record details', { resource: t(resource.label) })}${detailReference && detailTitle !== detailReference ? ` · ${detailReference}` : ''}`}
      >
        <div className="record-detail">
          {resource.slug === 'bookings' && (
            <Link className="text-link" to={'/payment-plans?booking=' + record.id}>
              View installment plan
            </Link>
          )}
          <div className="detail-summary">
            <span className="detail-icon">
              <resource.icon size={23} />
            </span>
            <div>
              <h3>{detailTitle}</h3>
              {detailReference && detailTitle !== detailReference && (
                <small className="record-id">{detailReference}</small>
              )}
            </div>
            <div className="detail-actions">
              {['vendors', 'suppliers'].includes(resource.slug) && can('finance.read') && (
                <Button variant="secondary" asChild>
                  <Link to={'/plot-statement/vendor/' + record.id}>
                    {t('Seller (purchase) statement')}
                  </Link>
                </Button>
              )}
              {resource.slug === 'inventory' &&
                detail.status === 'AVAILABLE' &&
                can('bookings.create') && (
                  <Button size="small" asChild>
                    <Link to={'/bookings/new' + queryString({ unitId: record.id })}>
                      {t('Sell property')}
                    </Link>
                  </Button>
                )}
              {['vendors', 'suppliers'].includes(resource.slug) &&
                createOperation('supplier-payments') && (
                  <Button size="small" asChild>
                    <Link
                      to={'/supplier-payments' + queryString({ vendorId: record.id, create: '1' })}
                    >
                      {t('Make payment')}
                    </Link>
                  </Button>
                )}
              {resource.slug === 'partners' && (
                <Button size="small" variant="secondary" asChild>
                  <Link to={'/capital-transactions' + queryString({ partnerId: record.id })}>
                    {t('View partner transactions')}
                  </Link>
                </Button>
              )}
              {resource.slug === 'recovery' &&
                Boolean(detail.bookingId) &&
                can('payments.read') &&
                createOperation('collections') && (
                  <Button size="small" asChild>
                    <Link
                      to={
                        '/collections' + queryString({ bookingId: detail.bookingId, create: '1' })
                      }
                    >
                      {t('Receive payment')}
                    </Link>
                  </Button>
                )}
              {(resource.slug === 'transfers' || resource.slug === 'possessions') &&
                ['PENDING', 'COMPLETED'].includes(String(detail.status)) &&
                Boolean(record.id) && (
                  <Button size="small" variant="secondary" onClick={() => setPrintOwnership(true)}>
                    <Printer size={14} /> {t('Print customer copy')}
                  </Button>
                )}
              {(resource.slug === 'journals' ||
                (resource.slug === 'property-purchases' && Boolean(detail.journalId))) &&
                can('finance.read') && (
                  <Button size="small" variant="secondary" onClick={() => setVoucher(true)}>
                    {t('Print voucher')}
                  </Button>
                )}
              {resource.slug === 'inventory' &&
                can('bookings.cancel') &&
                (['BOOKED', 'SOLD'].includes(String(detail.status)) ||
                  (Array.isArray(detail.bookings) && detail.bookings.length > 0)) && (
                  <Button
                    size="small"
                    variant="secondary"
                    onClick={() => setUnassignOpen(true)}
                    style={{ gap: 5 }}
                  >
                    <RotateCcw size={14} />
                    {t('Unassign property')}
                  </Button>
                )}
              {resource.slug === 'bookings' &&
                can('bookings.cancel') &&
                ['CONFIRMED', 'DRAFT'].includes(String(detail.status)) && (
                  <Button
                    size="small"
                    variant="secondary"
                    onClick={() => setUnassignOpen(true)}
                    style={{ gap: 5 }}
                  >
                    <RotateCcw size={14} />
                    {t('Retract booking')}
                  </Button>
                )}
              {actionsFor(resource, detail)
                .filter((op) => !op.path.endsWith('/reschedule'))
                .map((op) => (
                  <Button
                    key={op.id}
                    size="small"
                    variant="secondary"
                    onClick={() =>
                      setAction({ operation: op, title: actionTitle(op, resource), record: detail })
                    }
                  >
                    {t(actionTitle(op, resource))}
                  </Button>
                ))}
              {resource.slug === 'inventory' && can('users.manage') && can('inventory.update') && (
                <Button
                  size="small"
                  variant="danger"
                  onClick={() => setDeleteOpen(true)}
                  style={{ gap: 5 }}
                >
                  <Trash2 size={14} />
                  {t('Delete property')}
                </Button>
              )}
              {resource.slug === 'bookings' && can('users.manage') && (
                <Button
                  size="small"
                  variant="danger"
                  onClick={() => setDeleteOpen(true)}
                  style={{ gap: 5 }}
                >
                  <Trash2 size={14} />
                  {t('Delete booking')}
                </Button>
              )}
            </div>
          </div>
          <div className="tabs" role="tablist">
            <button
              role="tab"
              aria-selected={tab === 'overview'}
              onClick={() => setTab('overview')}
            >
              {t('Overview')}
            </button>
            {Object.keys(position).length > 0 && (
              <button
                role="tab"
                aria-selected={tab === 'position'}
                onClick={() => setTab('position')}
              >
                {t('Payment position')}
              </button>
            )}
            {resource.slug === 'inventory' && can('finance.read') && (
              <button
                role="tab"
                aria-selected={tab === 'financials'}
                onClick={() => setTab('financials')}
              >
                Financials
              </button>
            )}
            {['vendors', 'suppliers'].includes(resource.slug) && can('finance.read') && (
              <button
                role="tab"
                aria-selected={tab === 'supplier-statement'}
                onClick={() => setTab('supplier-statement')}
              >
                {detail.category === 'SELLER'
                  ? t('Seller (purchase) statement')
                  : t('Supplier statement')}
              </button>
            )}
            {collections.map(([key]) => (
              <button key={key} role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>
                {humanize(key)}
              </button>
            ))}
          </div>
          {query.isError ? (
            <ErrorState error={query.error} retry={() => void query.refetch()} />
          ) : query.isLoading && hasDetail ? (
            <Skeleton />
          ) : tab === 'overview' ? (
            <>
              {['inventory', 'customers'].includes(resource.slug) &&
                Array.isArray(detail.bookings) && (
                  <section className="detail-portfolio">
                    <h4>
                      {t(resource.slug === 'customers' ? 'Booked properties' : 'Current customers')}
                    </h4>
                    {resource.slug === 'customers' && (
                      <PaymentStatus value={detail.paymentStatus} />
                    )}
                    <PortfolioLinks
                      record={detail}
                      kind={resource.slug as 'customers' | 'inventory'}
                    />
                  </section>
                )}
              {photos.length > 0 && (
                <section className="detail-photos" aria-label={t('Photos')}>
                  <h4>{t('Photos')}</h4>
                  <DisplayValue name="photoIds" value={photos} />
                </section>
              )}
              {resource.slug === 'customers' &&
                can('customers.portal.manage') &&
                record.id &&
                projectId && <CustomerAccess projectId={projectId} customerId={record.id} />}
              {resource.slug === 'property-purchases' && detail.status === 'DRAFT' && (
                <div className="document-notice" style={{ marginBottom: 16 }}>
                  <strong>{t('Draft Status: Not yet recorded in financial accounts')}</strong>
                  <p style={{ margin: '4px 0 0', fontSize: 12 }}>
                    {t(
                      'Review the purchase cost, then select "Post purchase" to add the property to inventory and create the accounting voucher.',
                    )}
                  </p>
                </div>
              )}
              {resource.slug === 'property-purchases' && detail.status === 'POSTED' && (
                <div
                  className="document-notice"
                  style={{ marginBottom: 16, borderInlineStartColor: 'var(--success, #16a34a)' }}
                >
                  <strong>{t('Posted')}</strong>
                  <p style={{ margin: '4px 0 0', fontSize: 12 }}>
                    {t(
                      'This purchase is officially recorded in project ledger accounts. Click "Print voucher" above to view or print the accounting debit/credit breakdown.',
                    )}
                  </p>
                </div>
              )}
              {resource.slug === 'bookings' && (
                <BookingCommission projectId={projectId!} bookingId={String(record.id)} />
              )}
              {resource.slug === 'dealers' && <DealerCommissions detail={detail} />}
              <dl className="detail-grid">
                {Object.entries(detail)
                  .filter(
                    ([k, v]) =>
                      !(k === 'photoId' && photos.length) &&
                      !hidden.has(k) &&
                      !(
                        resource.slug === 'bookings' &&
                        k === 'brokerageFee' &&
                        !detail.brokerName &&
                        Number(v) === 0
                      ) &&
                      (!/Id$/.test(k) || /photoId|proofImageId/.test(k)) &&
                      v !== null &&
                      k !== 'expenseItems' &&
                      (typeof v !== 'object' ||
                        [
                          'customer',
                          'unit',
                          'booking',
                          'vendor',
                          'journal',
                          'reversal',
                          'dealer',
                        ].includes(k)),
                  )
                  .map(([k, v]) => (
                    <div key={k}>
                      <dt>
                        {k === 'vendor' && resource.slug === 'property-purchases'
                          ? t('Seller (purchase)')
                          : humanize(k)}
                      </dt>
                      <dd>
                        {resource.slug === 'installments' && k === 'label' ? (
                          installmentLabel(v)
                        ) : (
                          <DisplayValue name={k} value={v} />
                        )}
                      </dd>
                    </div>
                  ))}
              </dl>
              {resource.slug === 'bookings' && Array.isArray(detail.sellingExpenseItems) && (
                <SellingExpenses
                  items={detail.sellingExpenseItems as SellingExpenseItem[]}
                  total={String(detail.sellingExpensesTotal ?? '0')}
                />
              )}
              {resource.slug === 'inventory' &&
                can('finance.read') &&
                ['BOOKED', 'SOLD', 'TRANSFER_PENDING', 'POSSESSION_READY', 'POSSESSED'].includes(
                  String(detail.status),
                ) &&
                record.id && <PropertySellingCosts unitId={String(record.id)} />}
              {resource.slug === 'property-purchases' &&
                Array.isArray(detail.expenseItems) &&
                detail.expenseItems.length > 0 && (
                  <section className="detail-section" style={{ marginTop: 20 }}>
                    <h4 style={{ fontSize: 14, fontWeight: 600, marginBottom: 10 }}>
                      {t('Renovation & Building Expenses')} ({detail.expenseItems.length})
                    </h4>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {(
                        detail.expenseItems as Array<{
                          id?: string;
                          name: string;
                          amount: string | number;
                        }>
                      ).map((item, i) => (
                        <div
                          key={item.id || i}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            padding: '8px 12px',
                            borderRadius: 6,
                            background: 'var(--surface-active, #f8fafc)',
                            border: '1px solid var(--border)',
                            fontSize: 13,
                          }}
                        >
                          <span style={{ fontWeight: 500 }}>{item.name}</span>
                          <span style={{ fontWeight: 600, color: 'var(--primary, #0284c7)' }}>
                            <Money value={item.amount} />
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              {detail.verification != null && <VerificationSummary value={detail.verification} />}
              {resource.slug === 'users' && record.id && (
                <div className="detail-links">
                  <Link
                    className="btn btn-primary btn-small"
                    to={'/users/' + record.id}
                    onClick={onClose}
                  >
                    <ArrowUpRight size={13} />
                    {t('View user')}
                  </Link>
                </div>
              )}
              {resource.slug === 'customers' && (
                <div className="detail-links">
                  <Link
                    className="btn btn-secondary btn-small"
                    to={'/customers/' + record.id}
                    onClick={onClose}
                  >
                    <ArrowUpRight size={13} />
                    {t('View customer')}
                  </Link>
                  {can('customers.view_sensitive') && (
                    <Button
                      variant="secondary"
                      size="small"
                      onClick={async () => {
                        try {
                          const r = await api<{ identity: string }>(
                            resolvePath(projectRoot + '/customers/{id}/identity', {
                              id: record.id!,
                            }),
                          );
                          setIdentity(r.identity);
                        } catch (e) {
                          toast.error(
                            e instanceof Error ? errorMessage(e) : t('Unable to reveal identity'),
                          );
                        }
                      }}
                    >
                      {identity ?? t('Reveal identity')}
                    </Button>
                  )}
                  {can('reports.read') && (
                    <Link
                      className="btn btn-secondary btn-small"
                      to={'/reports?kind=customer-statement&customerId=' + record.id}
                      onClick={onClose}
                    >
                      <FileText size={15} />
                      {t('Customer Ledger')}
                      <ArrowUpRight size={13} />
                    </Link>
                  )}
                  {can('documents.read') && (
                    <Link
                      className="btn btn-secondary btn-small"
                      to={'/documents?customerId=' + record.id}
                      onClick={onClose}
                    >
                      {t('Customer documents')}
                    </Link>
                  )}
                </div>
              )}
              {resource.slug === 'collections' && row(detail.receipt).id && can('payments.read') ? (
                <Button variant="secondary" onClick={() => setReceipt(true)}>
                  {t('View receipt')}
                </Button>
              ) : null}
              {resource.slug === 'bookings' && (
                <div className="detail-links">
                  <Button variant="secondary" size="small" onClick={() => setPropertyFile(true)}>
                    <FileText size={15} />
                    {t('Computerized Property File')}
                  </Button>
                  <Link
                    className="btn btn-secondary btn-small"
                    to={'/collections?bookingId=' + record.id}
                    onClick={onClose}
                  >
                    {t('View payments')}
                    <ArrowUpRight size={13} />
                  </Link>
                  <Link
                    className="btn btn-secondary btn-small"
                    to={'/documents?bookingId=' + record.id}
                    onClick={onClose}
                  >
                    {t('Booking documents')}
                  </Link>
                </div>
              )}
              {detail.payload && typeof detail.payload === 'object' && (
                <div className="payload-details">
                  <h4>{t('Requested terms')}</h4>
                  <dl className="detail-grid">
                    {Object.entries(row(detail.payload))
                      .filter(([, v]) => typeof v !== 'object')
                      .map(([k, v]) => (
                        <div key={k}>
                          <dt>{humanize(k)}</dt>
                          <dd>
                            <DisplayValue name={k} value={v} />
                          </dd>
                        </div>
                      ))}
                  </dl>
                  {Object.entries(row(detail.payload))
                    .filter(([, v]) => Array.isArray(v))
                    .map(([k, v]) => (
                      <div key={k}>
                        <h4>{humanize(k)}</h4>
                        <DataTable
                          data={asRows(v)}
                          columns={Object.keys(row(asRows(v)[0]))
                            .filter((key) => !hidden.has(key))
                            .slice(0, 8)}
                          controls={false}
                        />
                      </div>
                    ))}
                </div>
              )}
            </>
          ) : tab === 'financials' && record.id ? (
            <PropertyFinancialSummary unitId={String(record.id)} />
          ) : tab === 'supplier-statement' && record.id ? (
            <SupplierStatement vendorId={String(record.id)} />
          ) : tab === 'position' ? (
            <>
              <div className="position-cards">
                {['collected', 'outstanding', 'overdue', 'unallocated'].map((key) => (
                  <div key={key}>
                    <span>{humanize(key)}</span>
                    <strong>
                      <DisplayValue name={key} value={position[key]} />
                    </strong>
                  </div>
                ))}
              </div>
              <DataTable
                data={asRows(position.installments)}
                columns={['label', 'dueDate', 'amount', 'paid', 'outstanding', 'overdue']}
                controls={false}
              />
            </>
          ) : (
            collections
              .filter(([key]) => key === tab)
              .map(([key, values]) => (
                <DataTable
                  key={key}
                  data={asRows(values)}
                  columns={Object.keys(row(asRows(values)[0]))
                    .filter(
                      (k) =>
                        !hidden.has(k) &&
                        k !== 'id' &&
                        (typeof row(asRows(values)[0])[k] !== 'object' ||
                          ['customer', 'booking', 'unit'].includes(k)),
                    )
                    .slice(0, 8)}
                  controls={false}
                  actions={
                    key === 'snags' && can('possession.manage')
                      ? (snag) =>
                          !snag.resolvedAt && (
                            <Button
                              size="small"
                              variant="secondary"
                              onClick={() =>
                                setAction({
                                  operation: operation('post', projectRoot + '/snags/{id}/resolve'),
                                  title: 'Resolve snag',
                                  record: snag,
                                })
                              }
                            >
                              {t('Resolve')}
                            </Button>
                          )
                      : undefined
                  }
                />
              ))
          )}
        </div>
      </SideSheet>
      {receipt && <Receipt id={String(row(detail.receipt).id)} onClose={() => setReceipt(false)} />}
      {voucher && record.id && (
        <JournalVoucher
          id={String(resource.slug === 'property-purchases' ? detail.journalId : record.id)}
          onClose={() => setVoucher(false)}
        />
      )}
      {printOwnership && record.id && (
        <OwnershipCasePrint
          kind={resource.slug as OwnershipCaseKind}
          id={String(record.id)}
          onClose={() => setPrintOwnership(false)}
        />
      )}
      {propertyFile && record.id && (
        <PropertyFileModal bookingId={String(record.id)} onClose={() => setPropertyFile(false)} />
      )}
      {action &&
        (resource.slug === 'property-purchases' &&
        ((action.operation.method === 'post' &&
          action.operation.path.endsWith('/property-purchases')) ||
          (action.operation.method === 'patch' &&
            action.operation.path.endsWith('/property-purchases/{id}'))) ? (
          <PropertyPurchaseWizard
            operation={action.operation}
            record={action.record}
            onClose={() => setAction(null)}
            onSuccess={() => {
              setAction(null);
              if (hasDetail) void query.refetch();
            }}
          />
        ) : (
          <OperationDialog
            {...action}
            onClose={() => setAction(null)}
            onSuccess={() => {
              if (
                (resource.slug === 'transfers' && action.operation.path.endsWith('/complete')) ||
                (resource.slug === 'possessions' && action.operation.path.endsWith('/handover'))
              )
                setPrintOwnership(true);
              setAction(null);
              if (hasDetail) void query.refetch();
            }}
          />
        ))}
      {unassignOpen && (
        <UnassignPropertyModal
          open={unassignOpen}
          onClose={() => setUnassignOpen(false)}
          onSuccess={() => {
            if (hasDetail) void query.refetch();
          }}
          unitId={resource.slug === 'inventory' ? String(detail.id) : undefined}
          unitNumber={resource.slug === 'inventory' ? String(detail.number) : undefined}
          bookingId={resource.slug === 'bookings' ? String(detail.id) : undefined}
          bookingReference={resource.slug === 'bookings' ? String(detail.reference) : undefined}
          customerName={
            resource.slug === 'bookings' ? String(row(detail.customer).name ?? '') : undefined
          }
          initialCollected={
            resource.slug === 'bookings'
              ? String(row(detail.position).collected ?? detail.paid ?? '0')
              : undefined
          }
        />
      )}
      {deleteOpen && (
        <DeleteWithPasswordModal
          open={deleteOpen}
          onClose={() => setDeleteOpen(false)}
          onSuccess={() => {
            onClose();
          }}
          title={resource.slug === 'inventory' ? t('Delete property') : t('Delete booking')}
          itemType={resource.slug === 'inventory' ? 'property' : 'booking'}
          itemName={
            resource.slug === 'inventory' ? String(detail.number ?? detail.id) : detailTitle
          }
          apiPath={
            resource.slug === 'inventory'
              ? `/projects/${projectId}/units/${detail.id}`
              : `/projects/${projectId}/bookings/${detail.id}`
          }
        />
      )}
    </>
  );
}
