import { Link } from 'react-router-dom';
import { t, useLocale } from '../lib/i18n';
import { useEffect, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError } from '../lib/api';
import { resolvePath } from '../lib/contract';
import { queryClient } from '../lib/query';
import { humanize, moneyFields, moneyWithWords } from '../lib/format';
import { ratePerMarla } from '../lib/exact-money';
import { Money } from './Money';
import { row, type Operation, type Row } from '../lib/types';
import {
  Button,
  Modal,
  ModalClose,
  SideSheet,
  SheetActions,
  SheetProgress,
  ErrorState,
  Badge,
} from './ui';
import { SchemaForm, propertyAttachmentFields } from './SchemaForm';
import { JobStatus } from './JobStatus';
import { useUnsavedChanges, confirmDiscard } from '../hooks/use-unsaved';
import { CsvImport } from './CsvImport';
import { DataTable } from './DataTable';
import { asRows } from '../lib/types';
import { VerificationSummary, OwnershipParties } from './OwnershipVerification';
import { PlotCapacityNotice } from './PlotCapacityNotice';
import { validationDetails } from '../lib/error-messages';
export function OperationDialog({
  operation,
  title,
  record,
  initial,
  onClose,
  onSuccess,
}: {
  operation: Operation;
  title: string;
  record?: Row;
  initial?: Row;
  onClose: () => void;
  onSuccess?: (value: unknown) => void;
}) {
  useLocale();
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const [review, setReview] = useState<Row | null>(null);
  const [draft, setDraft] = useState<Row>();
  const [propertyStep, setPropertyStep] = useState<'details' | 'attachments'>('details');
  function prepare(values: Row) {
    mutation.reset();
    setDraft(values);
    setReview(values);
  }
  const [key] = useState(() => crypto.randomUUID());
  const [done, setDone] = useState<unknown>();
  const submitting = useRef(false);
  const [customerLoginEnabled, setCustomerLoginEnabled] = useState(false);
  const customerCreate = operation.method === 'post' && operation.path.endsWith('/customers');
  const capitalChange =
    /\/capital-transactions\/\{id\}$/.test(operation.path) &&
    ['patch', 'delete'].includes(operation.method);
  const sourceSchema = operation.body ?? { type: 'object', properties: {} };
  const bodySchema = capitalChange
    ? {
        ...sourceSchema,
        properties: Object.fromEntries(
          Object.entries(sourceSchema.properties ?? {}).filter(
            ([field]) => field !== 'expectedJournalId',
          ),
        ),
        required: sourceSchema.required?.filter((field) => field !== 'expectedJournalId'),
      }
    : sourceSchema;
  const purchasePosting = operation.path.endsWith('/property-purchases/{id}/post');
  const confirmationOnly =
    purchasePosting ||
    (bodySchema.type === 'object' &&
      !Object.keys(bodySchema.properties ?? {}).length &&
      !bodySchema.anyOf &&
      !bodySchema.allOf &&
      !bodySchema.$ref);
  const deleteStaff = operation.method === 'delete' && operation.path === '/users/{id}';
  const staffAccess = operation.path === '/users' || operation.path === '/users/{id}/access';
  const bookingConfirmation = operation.path.endsWith('/bookings/{id}/confirm');
  const propertyForm =
    /\/units(?:\/\{id\})?$/.test(operation.path) &&
    (operation.method === 'post' || operation.method === 'patch');
  const centered =
    confirmationOnly ||
    operation.method === 'delete' ||
    /\/(?:reverse|void|cancel|lock|revoke-sessions)$/.test(operation.path);
  const Dialog = centered ? Modal : SideSheet;
  const reviewValues = confirmationOnly
    ? Object.fromEntries(
        Object.entries({
          [bookingConfirmation ? 'Booking number' : 'Reference']: record?.reference,
          Name: record?.name ?? record?.title ?? record?.number,
          Email: deleteStaff ? record?.email : undefined,
          Member: row(record?.customer).name,
          ...(purchasePosting
            ? {
                Seller: row(record?.vendor).name,
                'Purchase price': moneyWithWords(record?.price),
                'Non-recoverable purchase taxes': moneyWithWords(record?.taxes),
                'Purchase legal fees': moneyWithWords(record?.legalFees),
                'Dealer commission': moneyWithWords(record?.brokerage),
                'Other direct purchase costs': moneyWithWords(record?.otherCosts),
              }
            : {}),
          Property: row(record?.unit).number,
          Booking: row(record?.booking).reference,
          'New owner': row(record?.buyer).name,
          'Period start': record?.startDate,
          'Period end': record?.endDate,
          verification: record?.verification,
          'Payment type': record?.paymentType ? humanize(String(record.paymentType)) : undefined,
          Amount: record?.amount == null ? undefined : moneyWithWords(record.amount),
          'Total payable': record?.total == null ? undefined : moneyWithWords(record.total),
        }).filter(([, value]) => value != null && value !== ''),
      )
    : (review ?? {});
  const inventoryRate = propertyForm
    ? ratePerMarla(review?.price, review?.size, review?.measurementUnit)
    : null;
  useUnsavedChanges(Boolean(draft || review) && !done);
  const hasIdempotency = operation.parameters.some((p) => p.name === 'Idempotency-Key');
  const mutation = useMutation({
    mutationFn: (body: Row) =>
      api(
        resolvePath(operation.path, {
          ...(record?.id ? { id: record.id } : {}),
          ...((operation.path === '/projects/{projectId}' ||
            operation.path === '/projects/{projectId}/settings') &&
          record?.id
            ? { projectId: record.id }
            : {}),
        }),
        {
          method: operation.method.toUpperCase(),
          body: purchasePosting
            ? { expectedTotal: String(record?.total), expectedUpdatedAt: record?.updatedAt }
            : capitalChange
              ? { ...body, expectedJournalId: record?.journalId }
              : body,
          idempotencyKey: hasIdempotency ? key : undefined,
        },
      ),
    onSuccess: (data, body) => {
      if (!mounted.current) {
        void queryClient.invalidateQueries();
        return;
      }
      setDone(data ?? {});
      setCustomerLoginEnabled(customerCreate && Boolean(body.email));
      setDraft(undefined);
      setReview(null);
      toast.success(t('Saved successfully'));
      void queryClient.invalidateQueries();
      onSuccess?.(data);
    },
    onSettled: () => {
      submitting.current = false;
    },
  });
  const uncertain = mutation.error instanceof ApiError && mutation.error.status === 0;
  const accessValues =
    operation.path === '/users/{id}/access' && record
      ? {
          roleIds: asRows(record.roles).map((link) => link.roleId ?? row(link.role).id),
          projectIds: asRows(record.projects).map((link) => link.projectId ?? row(link.project).id),
        }
      : undefined;
  const values =
    initial ??
    accessValues ??
    ((operation.method === 'patch' || operation.path.endsWith('/price')) && record
      ? Object.fromEntries(
          Object.keys(bodySchema.properties ?? {})
            .filter(
              (k) =>
                record[k] !== undefined ||
                (k === 'seller' &&
                  operation.path === '/projects/{projectId}' &&
                  record.defaultSellerId !== undefined),
            )
            .map((k) => [
              k,
              bodySchema.properties?.[k]?.format === 'date' && typeof record[k] === 'string'
                ? String(record[k]).slice(0, 10)
                : k === 'permissions' && Array.isArray(record.permissions)
                  ? record.permissions.map((p) =>
                      typeof p === 'string' ? p : row(p).permissionKey,
                    )
                  : k === 'seller' && record.defaultSellerId !== undefined
                    ? record.defaultSellerId
                      ? { id: record.defaultSellerId }
                      : null
                    : record[k],
            ]),
        )
      : undefined);
  return (
    <Dialog
      open
      busy={mutation.isPending}
      onOpenChange={(open) => !open && onClose()}
      beforeClose={async () =>
        !mutation.isPending && (!!done || confirmationOnly || (await confirmDiscard()))
      }
      title={done ? t('Request completed') : title}
      className={customerCreate ? 'customer-sheet' : undefined}
      description={
        done
          ? undefined
          : confirmationOnly
            ? t('Review the details below, then confirm.')
            : t('Complete the fields below, then review before saving.')
      }
      {...(centered
        ? {}
        : {
            size:
              propertyForm ||
              customerCreate ||
              operation.path === '/projects' ||
              Boolean(bodySchema.properties?.verification)
                ? ('wide' as const)
                : ('standard' as const),
            scrollKey: done ? 'done' : review ? 'review' : propertyStep,
            progress:
              propertyForm && !done ? (
                <SheetProgress
                  steps={['Property details', 'Features & photos', 'Review']}
                  current={review ? 2 : propertyStep === 'details' ? 0 : 1}
                />
              ) : undefined,
          })}
    >
      <div className="modal-body">
        {operation.path.endsWith('/lock') && !done && (
          <p className="document-notice">
            {t(
              'Closing this accounting period is permanent. New entries and backdated postings in this period will be rejected. Confirm the dates before continuing.',
            )}
          </p>
        )}
        {purchasePosting && !done && (
          <p className="document-notice">
            {t(
              'Posting records the property in inventory and the amount owed to the seller (purchase). Make the seller (purchase) payment separately. Reverse the entry to correct posted costs.',
            )}
          </p>
        )}
        {done ? (
          <div className="success-panel">
            <CheckCircle2 size={40} />
            <h3>
              {deleteStaff
                ? t('System user deleted')
                : operation.path.startsWith('/users')
                  ? t('Saved successfully')
                  : t(bookingConfirmation ? 'Booking confirmed' : 'Saved to your project')}
            </h3>
            <p>{t('Your changes have been saved.')}</p>
            {customerCreate && (
              <p>
                {customerLoginEnabled
                  ? t(
                      'Member portal access is active. Their login ID and generated password are queued for email delivery.',
                    )
                  : t(
                      'Member record saved. Send an invitation from Member portal access when you want to enable login.',
                    )}
              </p>
            )}
            {Boolean(row(done).status) && <Badge value={row(done).status} />}
            <div className="result-references">
              {Object.entries(row(done))
                .filter(([k, v]) => (k === 'name' || k === 'reference' || k === 'code') && v)
                .map(([k, v]) => (
                  <div key={k}>
                    <span>{humanize(k)}</span>
                    <code>
                      {typeof v === 'object'
                        ? String(row(v).reference ?? row(v).name ?? 'Created')
                        : String(v)}
                    </code>
                  </div>
                ))}
            </div>
            {operation.path.endsWith('/generate') && row(done).id ? (
              <JobStatus id={String(row(done).id)} />
            ) : null}
            {operation.path === '/projects' && row(done).id && (
              <Button asChild>
                <Link to={'/projects?record=' + row(done).id} onClick={onClose}>
                  Continue project setup
                </Link>
              </Button>
            )}
            <SheetActions>
              <div className="dialog-actions">
                <ModalClose asChild>
                  <Button variant="secondary">{t('Done')}</Button>
                </ModalClose>
              </div>
            </SheetActions>
          </div>
        ) : review || confirmationOnly ? (
          <>
            <div className="review-notice" tabIndex={-1} data-sheet-focus>
              <AlertTriangle size={20} />
              <div>
                <strong>{t('Confirm this action')}</strong>
                <p>
                  {t(
                    deleteStaff
                      ? 'This permanently deletes the unused account. For accounts with sign-ins or linked records, use Deactivate account.'
                      : capitalChange
                        ? operation.method === 'delete'
                          ? 'This removes the partner transaction and undoes its effect on cash and partner balances. The accounting history is retained.'
                          : 'This updates the existing transaction and adjusts cash and partner balances automatically. The original accounting entries are retained for reference.'
                        : bookingConfirmation
                          ? 'This confirms the booking. Payments can be recorded afterward.'
                          : 'Check the details below, then save your changes.',
                  )}
                </p>
              </div>
            </div>
            {staffAccess && review && (
              <p>
                {asRows(review.projectIds).length
                  ? t('{0} assigned projects', { '0': asRows(review.projectIds).length })
                  : t('No projects assigned')}
              </p>
            )}
            {Array.isArray(reviewValues.units) && (
              <DataTable
                data={asRows(reviewValues.units).slice(0, 10)}
                columns={['number', 'type', 'size', 'price', 'phase', 'block']}
                controls={false}
              />
            )}
            {Object.keys(reviewValues).length > 0 && (
              <>
                {reviewValues.bookingId &&
                /\/(transfers|possessions)(?:\/|$)/.test(operation.path) ? (
                  <OwnershipParties
                    bookingId={reviewValues.bookingId}
                    buyerId={reviewValues.buyerId}
                  />
                ) : null}
                <dl className="review-values">
                  {Object.entries(reviewValues)
                    .filter(([k]) => !/Ids?$/.test(k) && k !== 'updatedAt')
                    .map(([k, v]) =>
                      k === 'verification' ? (
                        <div className="verification-review" key={k}>
                          <VerificationSummary value={v} />
                        </div>
                      ) : (
                        <div key={k}>
                          <dt>
                            {k === 'charges' && operation.path.includes('/transfers')
                              ? t('Transfer fee')
                              : propertyForm && k === 'price'
                                ? t('Total demand price')
                                : humanize(k)}
                          </dt>
                          <dd>
                            {/password|identity|cnic/i.test(k) ? (
                              '••••••••'
                            ) : !confirmationOnly &&
                              moneyFields.test(k) &&
                              (typeof v === 'string' || typeof v === 'number') ? (
                              <Money value={v} />
                            ) : Array.isArray(v) ? (
                              t('{0} entries', { '0': v.length })
                            ) : typeof v === 'object' ? (
                              t('Configured')
                            ) : k === 'category' && v === 'SELLER' ? (
                              humanize(v)
                            ) : (
                              String(v)
                            )}
                          </dd>
                        </div>
                      ),
                    )}
                  {inventoryRate && (
                    <div>
                      <dt>{t('Rate per marla')}</dt>
                      <dd>
                        <Money value={inventoryRate} showWords={false} />
                      </dd>
                    </div>
                  )}
                </dl>
              </>
            )}
            {operation.path === '/projects/{projectId}' && record?.id && (
              <PlotCapacityNotice projectId={String(record.id)} />
            )}
            {mutation.error && <ErrorState error={mutation.error} />}
            <SheetActions>
              <div className="form-footer">
                {confirmationOnly ? (
                  <ModalClose asChild>
                    <Button variant="secondary" disabled={mutation.isPending}>
                      {t('Cancel')}
                    </Button>
                  </ModalClose>
                ) : (
                  <Button
                    variant="secondary"
                    disabled={mutation.isPending || uncertain}
                    onClick={() => {
                      if (
                        propertyForm &&
                        validationDetails(mutation.error).some(
                          ({ path }) =>
                            typeof path[0] === 'string' && !propertyAttachmentFields.has(path[0]),
                        )
                      )
                        setPropertyStep('details');
                      setReview(null);
                    }}
                  >
                    {t('Back to details')}
                  </Button>
                )}
                <Button
                  busy={mutation.isPending}
                  variant={
                    operation.method === 'delete' ||
                    /reverse|cancel|delete|withdraw|lock|revoke/.test(operation.path)
                      ? 'danger'
                      : 'primary'
                  }
                  disabled={uncertain && !hasIdempotency}
                  onClick={() => {
                    if (submitting.current) return;
                    submitting.current = true;
                    mutation.mutate(confirmationOnly ? {} : review!);
                  }}
                >
                  {uncertain
                    ? t('Retry the same request')
                    : t(
                        confirmationOnly
                          ? title
                          : propertyForm
                            ? 'Save and submit'
                            : 'Confirm & submit',
                      )}
                </Button>
              </div>
            </SheetActions>
            {uncertain && (
              <p className="muted">
                {hasIdempotency
                  ? t(
                      'The original request key is retained. Retrying cannot create a duplicate payment.',
                    )
                  : t(
                      'Close this dialog and check the latest records before starting another request.',
                    )}
              </p>
            )}
          </>
        ) : (
          <>
            {operation.path.endsWith('/units/import') && (
              <CsvImport schema={bodySchema} onReady={prepare} />
            )}
            <SchemaForm
              schema={bodySchema}
              initial={draft ?? values}
              onSubmit={prepare}
              entityId={record?.id}
              operationPath={operation.path}
              error={mutation.error}
              propertyStep={propertyForm ? propertyStep : undefined}
              onPropertyStep={propertyForm ? setPropertyStep : undefined}
              dismissible={!centered}
            />
          </>
        )}
      </div>
    </Dialog>
  );
}
