import { humanize } from '../../lib/format';
import { allPages } from '../../lib/pages';
import { exactMoney, moneyPayload, ratePerMarla } from '../../lib/exact-money';
import { useUnsavedChanges, confirmDiscard } from '../../hooks/use-unsaved';
import { MoneyInput } from '../../components/MoneyInput';
import { Money } from '../../components/Money';
import { useState, useMemo, useId } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ArrowRight, ArrowLeft, UserPlus, X } from 'lucide-react';
import { toast } from 'sonner';
import { can } from '../../stores/auth';
import { api, ApiError } from '../../lib/api';
import { operation, projectRoot } from '../../lib/contract';
import { usePreferences } from '../../stores/preferences';
import { t, useLocale } from '../../lib/i18n';
import { SchemaForm } from '../../components/SchemaForm';

import {
  Button,
  SideSheet,
  ErrorState,
  Skeleton,
  SheetActions,
  SheetProgress,
  ModalClose,
} from '../../components/ui';
import type { Row, Operation } from '../../lib/types';
import './property-wizard.css';

const inventorySchema = operation('post', projectRoot + '/units').body!;

const propertySchema = {
  ...inventorySchema,
  required: inventorySchema.required?.filter((key) => !['price', 'charges'].includes(key)),
  properties: Object.fromEntries(
    Object.entries(inventorySchema.properties ?? {}).filter(
      ([key]) => !['price', 'charges'].includes(key),
    ),
  ),
};

type PurchaseProps = {
  operation?: Operation;
  record?: Row;
  onClose: () => void;
  onSuccess?: () => void;
};
export function PropertyPurchaseWizard(props: PurchaseProps) {
  const projectId = usePreferences((state) => state.projectId);
  // An edit must start from a fresh server snapshot. A cached detail can mount the
  // stateful editor before its background refresh and leave old expense fields in place.
  const openKey = useId();
  const full = useQuery({
    queryKey: ['purchase-edit-record', projectId, props.record?.id, openKey],
    enabled: Boolean(props.record?.id && projectId),
    queryFn: ({ signal }) =>
      api<Row>(`/projects/${projectId}/property-purchases/${props.record!.id}`, { signal }),
  });
  if (props.record?.id && !full.data)
    return (
      <SideSheet
        size="wide"
        open
        onOpenChange={(open) => !open && props.onClose()}
        title="Edit property purchase"
      >
        <div className="modal-body">
          {full.isError ? (
            <ErrorState error={full.error} retry={() => void full.refetch()} />
          ) : (
            <Skeleton />
          )}
        </div>
      </SideSheet>
    );
  if (full.data && full.data.status !== 'DRAFT')
    return (
      <SideSheet open title="Property purchase" onOpenChange={(open) => !open && props.onClose()}>
        <p className="modal-body">This purchase is read-only. Use Expenses to record new costs.</p>
      </SideSheet>
    );
  return (
    <PurchaseEditor
      key={`${projectId}:${props.record?.id ?? 'new'}`}
      {...props}
      record={full.data ?? props.record}
    />
  );
}

function PurchaseEditor({
  operation: _operation,
  record,
  onClose,
  onSuccess,
}: {
  operation?: Operation;
  record?: Row;
  onClose: () => void;
  onSuccess?: () => void;
}) {
  useLocale();
  const queryClient = useQueryClient();
  const projectId = usePreferences((s) => s.projectId);
  const currency = usePreferences((s) => s.currency) || 'PKR';
  const isEdit = Boolean(record?.id);

  // Seller and new property details first; costs and review second.
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Form State - Step 1
  const initialUnitId = record ? String(record.unitId ?? (record.unit as Row)?.id ?? '') : '';
  const [newProperty, setNewProperty] = useState<Row | null>(null);
  const [propertyTouched, setPropertyTouched] = useState(false);
  const [title, setTitle] = useState(() => (record?.title ? String(record.title) : ''));
  const [location, setLocation] = useState(() => (record?.location ? String(record.location) : ''));
  const [fileReference, setFileReference] = useState(() =>
    record?.fileReference ? String(record.fileReference) : '',
  );
  const [purchaseDate, setPurchaseDate] = useState(() =>
    record?.purchaseDate
      ? String(record.purchaseDate).slice(0, 10)
      : new Date().toISOString().slice(0, 10),
  );

  // Seller and agreement details belong to step 1.
  const [sellerChoice, setSellerChoice] = useState<string | null>(() =>
    record ? String(record.vendorId ?? (record.vendor as Row)?.id ?? '') : null,
  );
  const project = useQuery({
    queryKey: ['purchase-project-defaults', projectId],
    enabled: Boolean(projectId && can('projects.read')),
    queryFn: ({ signal }) => api<Row>(`/projects/${projectId}`, { signal }),
  });
  const vendorId = sellerChoice ?? String(project.data?.defaultSellerId ?? '');
  const [price, setPrice] = useState(() => (record?.price != null ? String(record.price) : ''));
  const initialDealerId = record ? String(record.dealerId ?? (record.dealer as Row)?.id ?? '') : '';
  // Inline Quick-Add States (No awkward second modal!)
  const [showQuickAddSeller, setShowQuickAddSeller] = useState(false);
  const [newSellerName, setNewSellerName] = useState('');
  const [newSellerPhone, setNewSellerPhone] = useState('');

  const [notes, setNotes] = useState(() => (record?.notes ? String(record.notes) : ''));
  const legacyCost = exactMoney(record?.otherCosts)
    .plus(exactMoney(record?.taxes))
    .plus(exactMoney(record?.legalFees))
    .plus(exactMoney(record?.brokerage));

  // Fetch Vendors
  const vendorsQuery = useQuery({
    queryKey: ['vendors-for-purchase', projectId],
    enabled: Boolean(projectId),
    retry: false,
    queryFn: ({ signal }) => allPages<Row>(`/projects/${projectId}/vendors?role=SELLER`, signal),
  });

  const sellerVendors = useMemo(() => vendorsQuery.data ?? [], [vendorsQuery.data]);

  // Quick Add Seller Mutation
  const createSellerMutation = useMutation({
    mutationFn: async () => {
      return api<Row>(`/projects/${projectId}/vendors`, {
        method: 'POST',
        body: {
          name: newSellerName.trim(),
          phone: newSellerPhone.trim(),
          category: 'SELLER',
        },
      });
    },
    onSuccess: (created) => {
      toast.success(t('Seller (purchase) registered successfully'));
      void vendorsQuery.refetch();
      if (created?.id) setSellerChoice(String(created.id));
      setNewSellerName('');
      setNewSellerPhone('');
      setShowQuickAddSeller(false);
    },
    onError: (err: unknown) => {
      toast.error(err instanceof ApiError ? err.message : t('Failed to create seller (purchase)'));
    },
  });

  const numPrice = exactMoney(price);
  const totalAcquisitionCost = numPrice.plus(legacyCost);
  const currentDraft = JSON.stringify({
    newProperty,
    title,
    location,
    fileReference,
    purchaseDate,
    sellerChoice,
    price,
    notes,
    newSellerName,
    newSellerPhone,
  });
  const [initialDraft] = useState(currentDraft);
  const dirty = propertyTouched || currentDraft !== initialDraft;
  useUnsavedChanges(dirty);

  const isStep1Valid = Boolean(vendorId && !showQuickAddSeller && (isEdit || newProperty));
  const isStep2Valid = Boolean(
    title.trim().length >= 2 &&
    fileReference.trim().length >= 2 &&
    purchaseDate &&
    vendorId &&
    numPrice.isFinite() &&
    numPrice.gt(0) && numPrice.decimalPlaces() <= 2,
  );

  const unit = newProperty ?? (record?.unit as Row | undefined);
  const rate = ratePerMarla(price, unit?.size, unit?.measurementUnit);
  const sellerName =
    sellerVendors.find((v) => v.id === vendorId)?.name ??
    createSellerMutation.data?.name ??
    (record?.vendor as Row)?.name ??
    (project.data?.defaultSeller as Row)?.name;
  const submitMutation = useMutation({
    mutationFn: () => {
      const payload = {
        unitId: isEdit ? initialUnitId || null : null,
        ...(!isEdit && newProperty
          ? { unit: { ...newProperty, price: moneyPayload(numPrice) } }
          : {}),
        dealerId: initialDealerId || null,
        vendorId,
        title: title.trim(),
        location: location.trim(),
        purchaseDate,
        price: moneyPayload(numPrice),
        fileReference: fileReference.trim(),
        notes: notes.trim(),
      };
      const path = '/projects/' + projectId + '/property-purchases';
      return isEdit && record?.id
        ? api(path + '/' + record.id, { method: 'PATCH', body: payload })
        : api(path, { method: 'POST', body: payload });
    },
    onSuccess: () => {
      toast.success(t(isEdit ? 'Purchase draft updated' : 'Purchase draft saved'));
      void queryClient.invalidateQueries();
      onSuccess?.();
      onClose();
    },
    onError: (error: unknown) => {
      toast.error(
        error instanceof ApiError ? error.message : t('Failed to save property purchase'),
      );
    },
  });

  return (
    <SideSheet
      size="wide"
      scrollKey={step}
      progress={
        <SheetProgress
          steps={['Property & seller', 'Purchase agreement', 'Review purchase']}
          current={step - 1}
          label={t('Property purchase steps')}
        />
      }
      open
      onOpenChange={(open) => !open && onClose()}
      busy={submitMutation.isPending}
      beforeClose={async () => !submitMutation.isPending && (!dirty || (await confirmDiscard()))}
      title={t(isEdit ? 'Edit Property Purchase Draft' : 'New Property Purchase')}
      description={t('Record the seller (purchase), property and purchase agreement.')}
    >
      <div className="pw-wizard">
        {/* ====================================================================
            STEP 1: SELLER, NEW PROPERTY AND AGREEMENT
            ==================================================================== */}
        {step === 1 && (
          <div className="pw-step-body">
            {/* Seller Selection with Smooth In-line Quick Add */}
            <div className="pw-form-group">
              <div
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
              >
                <label className="pw-label">
                  <span>{t('Seller (purchase)')}</span>
                  <span className="pw-req">*</span>
                </label>
                {!showQuickAddSeller && (
                  <button
                    type="button"
                    onClick={() => setShowQuickAddSeller(true)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--primary, #355e85)',
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    <UserPlus size={13} />
                    {t('+ Add New Seller (purchase)')}
                  </button>
                )}
              </div>

              {/* In-line Quick Add Seller Form */}
              {showQuickAddSeller ? (
                <div className="pw-inline-card">
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <div className="pw-inline-title">
                      <UserPlus size={14} />
                      {t('Register New Seller (purchase) Contact')}
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowQuickAddSeller(false)}
                      style={{
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        color: 'var(--muted)',
                      }}
                    >
                      <X size={15} />
                    </button>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <input
                      className="pw-input"
                      placeholder={t('Seller (purchase) full name')}
                      value={newSellerName}
                      onChange={(e) => setNewSellerName(e.target.value)}
                    />
                    <input
                      className="pw-input"
                      placeholder={t('Phone number (e.g. +92 300 1234567)')}
                      value={newSellerPhone}
                      onChange={(e) => setNewSellerPhone(e.target.value)}
                    />
                  </div>
                  <div
                    style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}
                  >
                    <Button
                      size="small"
                      variant="ghost"
                      onClick={() => setShowQuickAddSeller(false)}
                    >
                      {t('Cancel')}
                    </Button>
                    <Button
                      size="small"
                      variant="primary"
                      disabled={
                        createSellerMutation.isPending ||
                        !newSellerName.trim() ||
                        !newSellerPhone.trim()
                      }
                      onClick={() => createSellerMutation.mutate()}
                    >
                      {createSellerMutation.isPending
                        ? t('Saving...')
                        : t('Save & Select Seller (purchase)')}
                    </Button>
                  </div>
                </div>
              ) : (
                <select
                  className="pw-select"
                  aria-label={t('Seller (purchase)')}
                  value={vendorId}

                  onChange={(e) => setSellerChoice(e.target.value)}
                >
                  <option value="">{t('-- Choose Seller (purchase) --')}</option>
                  {vendorId && !sellerVendors.some((seller) => seller.id === vendorId) && (
                    <option value={vendorId}>
                      {String(
                        (project.data?.defaultSeller as Row)?.name ??
                          (record?.vendor as Row)?.name ??
                          t('Current project seller (purchase)'),
                      )}
                    </option>
                  )}
                  {sellerVendors.map((s) => (
                    <option key={String(s.id)} value={String(s.id)}>
                      {`${String(s.name ?? '')} (${String(s.phone ?? 'No phone')}) [${humanize(String(s.category ?? ''))}]`}
                    </option>
                  ))}
                </select>
              )}
              {vendorsQuery.isError && (
                <ErrorState error={vendorsQuery.error} retry={() => void vendorsQuery.refetch()} />
              )}
            </div>

            {isEdit && (
              <p className="muted">
                {t('Property')}: {String((record?.unit as Row)?.number ?? record?.title ?? '')}
              </p>
            )}
            {!isEdit && (
              <div className="pw-property-form">
                <SchemaForm
                  schema={propertySchema}
                  operationPath={projectRoot + '/units'}
                  initial={newProperty ?? undefined}
                  onChange={() => setPropertyTouched(true)}
                  submitDisabled={!vendorId || showQuickAddSeller}
                  label="Next"
                  footerNote=""
                  onSubmit={(values) => {
                    setNewProperty(values);
                    setStep(2);
                    if (!title || title === newProperty?.number)
                      setTitle(String(values.number ?? ''));
                    if (!location)
                      setLocation(
                        [values.phase, values.block, values.sector, values.tower, values.floor]
                          .filter(Boolean)
                          .join(', ') || String(project.data?.location ?? 'Project Site'),
                      );
                  }}
                />
              </div>
            )}
          </div>
        )}
        {step === 2 && (
          <div className="pw-step-body">
            <div className="pw-grid-2">
              <div className="pw-form-group">
                <label className="pw-label">
                  <span>{t('Property Title / Description')}</span>
                  <span className="pw-req">*</span>
                </label>
                <input
                  className="pw-input"
                  placeholder={t('e.g. Plot 42, Block B or 10-Kanal Commercial Land')}
                  aria-label={t('Property Title / Description')}
                  value={title}

                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>

              <div className="pw-form-group">
                <label className="pw-label">
                  <span>{t('Location / Site Details (optional)')}</span>
                </label>
                <input
                  className="pw-input"
                  placeholder={t('e.g. Main Boulevard, Sector C or GT Road Khasra 412')}
                  aria-label={t('Location / Site Details')}
                  value={location}

                  onChange={(e) => setLocation(e.target.value)}
                />
              </div>
            </div>

            {/* Agreement Ref & Acquisition Date */}
            <div className="pw-grid-2">
              <div className="pw-form-group">
                <label className="pw-label">
                  <span>{t('Agreement / File Reference')}</span>
                  <span className="pw-req">*</span>
                </label>
                <input
                  className="pw-input"
                  placeholder={t('e.g. AGR-2026-LND-01 or FILE-889')}
                  aria-label={t('Agreement / File Reference')}
                  value={fileReference}

                  onChange={(e) => setFileReference(e.target.value)}
                />
                <span style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 2 }}>
                  {t('Must be unique per seller (purchase) and project')}
                </span>
              </div>

              <div className="pw-form-group">
                <label className="pw-label">
                  <span>{t('Purchase Date')}</span>
                  <span className="pw-req">*</span>
                </label>
                <input
                  type="date"
                  className="pw-input"
                  aria-label={t('Purchase Date')}
                  value={purchaseDate}

                  onChange={(e) => setPurchaseDate(e.target.value)}
                />
              </div>
            </div>
            {/* Purchase Price Hero Input */}
            <div className="pw-form-group">
              <label className="pw-label" htmlFor="purchase-price">
                <span>
                  {t('Total purchase price')} ({currency})
                </span>
                <span className="pw-req">*</span>
              </label>
              <div className="pw-hero-input-wrap">
                <div className="pw-currency-prefix">{currency}</div>
                <MoneyInput
                  min="1"
                  step="any"
                  className="pw-hero-input"
                  placeholder="0.00"
                  id="purchase-price"
                  value={price}

                  onValueChange={setPrice}
                />
              </div>
              <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                {t('Total amount agreed with the seller for this property.')}
              </span>
            </div>
            {rate && (
              <p>
                {t('Rate per marla')} <Money value={rate} />
              </p>
            )}
            {/* Notes */}
            <div className="pw-form-group">
              <label className="pw-label">
                <span>{t('Purchase Notes')}</span>
              </label>
              <textarea
                className="pw-input"
                rows={2}
                placeholder={t(
                  'Optional notes regarding seller (purchase) agreement, possession, or development plan...',
                )}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>
        )}

        {/* ====================================================================
            STEP 2: REVIEW PURCHASE
            ==================================================================== */}
        {step === 3 && (
          <div className="pw-step-body">
            <dl>
              {[
                [t('Property'), unit?.number ?? title],
                [t('Property area'), [unit?.size, unit?.measurementUnit].filter(Boolean).join(' ')],
                [t('Seller (purchase)'), sellerName],
                [t('Agreement / File Reference'), fileReference],
                [t('Purchase Date'), purchaseDate],
                [t('Purchase Notes'), notes],
              ].map(([key, value]) =>
                value ? (
                  <div key={String(key)}>
                    <dt>{String(key)}</dt>
                    <dd>{String(value)}</dd>
                  </div>
                ) : null,
              )}
            </dl>
            <p>
              {t('Total purchase price')} <Money value={numPrice.toFixed(2)} />
            </p>
            {rate && (
              <p>
                {t('Rate per marla')} <Money value={rate} />
              </p>
            )}
            {legacyCost.gt(0) && (
              <p className="muted">
                {t('Historical direct costs')}: <Money value={legacyCost} />
              </p>
            )}
            {/* Grand Total Hero Banner */}
            <div className="pw-grand-total">
              <div>
                <div className="pw-grand-label">{t('Total Property Investment')}</div>
                <div className="pw-grand-sub">
                  {legacyCost.gt(0)
                    ? t('Purchase price and historical direct costs')
                    : t('Purchase price')}
                </div>
              </div>
              <div className="pw-grand-amount">
                <Money value={totalAcquisitionCost.toFixed(2)} />
              </div>
            </div>
          </div>
        )}

        {/* Wizard Footer Controls */}
        <SheetActions>
          <div className="pw-footer">
            <div>
              {step > 1 ? (
                <Button
                  variant="secondary"
                  disabled={submitMutation.isPending}
                  onClick={() => {
                    setStep(step === 3 ? 2 : 1);
                  }}
                >
                  <ArrowLeft size={15} style={{ marginRight: 6 }} />
                  {t('Back')}
                </Button>
              ) : (
                <ModalClose asChild>
                  <Button type="button" variant="secondary">
                    {t('Cancel')}
                  </Button>
                </ModalClose>
              )}
            </div>

            <div>
              {step < 3 ? (
                (step === 2 || isEdit) && (
                  <Button
                    variant="primary"
                    disabled={!isStep1Valid || (step === 2 && !isStep2Valid)}
                    onClick={() => setStep(step === 1 ? 2 : 3)}
                  >
                    {t('Next')}
                    <ArrowRight size={14} style={{ marginLeft: 6 }} />
                  </Button>
                )
              ) : (
                <Button
                  variant="primary"
                  disabled={submitMutation.isPending || !isStep1Valid || !isStep2Valid}
                  onClick={() => submitMutation.mutate()}
                >
                  <CheckCircle2 size={16} style={{ marginRight: 6 }} />
                  {submitMutation.isPending
                    ? isEdit
                      ? t('Updating...')
                      : t('Saving...')
                    : t('Save and submit')}
                </Button>
              )}
            </div>
          </div>
        </SheetActions>
      </div>
    </SideSheet>
  );
}
