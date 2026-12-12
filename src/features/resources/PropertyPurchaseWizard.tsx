import { allPages } from '../../lib/pages';
import { exactMoney, moneyPayload } from '../../lib/exact-money';
import { useUnsavedChanges, confirmDiscard } from '../../hooks/use-unsaved';
import { MoneyInput } from '../../components/MoneyInput';
import { Money } from '../../components/Money';
import { useState, useMemo, useId } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { CheckCircle2, ArrowRight, ArrowLeft, UserPlus, Check, X } from 'lucide-react';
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
  ModalClose,
} from '../../components/ui';
import type { Row, Operation } from '../../lib/types';
import './property-wizard.css';

const propertySchema = operation('post', projectRoot + '/units').body!;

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
  const projectId = usePreferences((s) => s.projectId);
  const currency = usePreferences((s) => s.currency) || 'PKR';
  const isEdit = Boolean(record?.id);

  // Seller and new property details first; costs and review second.
  const [step, setStep] = useState<1 | 2>(1);

  // Form State - Step 1
  const initialUnitId = record ? String(record.unitId ?? (record.unit as Row)?.id ?? '') : '';
  const [newProperty, setNewProperty] = useState<Row | null>(null);
  const [propertyConfirmed, setPropertyConfirmed] = useState(false);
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
  const initialBrokerage = record?.brokerage != null ? String(record.brokerage) : '0';
  const [brokerage, setBrokerage] = useState(initialBrokerage);
  const [taxes, setTaxes] = useState(() => (record?.taxes != null ? String(record.taxes) : '0'));
  const [legalFees, setLegalFees] = useState(() =>
    record?.legalFees != null ? String(record.legalFees) : '0',
  );

  // Inline Quick-Add States (No awkward second modal!)
  const [showQuickAddSeller, setShowQuickAddSeller] = useState(false);
  const [newSellerName, setNewSellerName] = useState('');
  const [newSellerPhone, setNewSellerPhone] = useState('');

  const [notes, setNotes] = useState(() => (record?.notes ? String(record.notes) : ''));
  const legacyCost = exactMoney(record?.otherCosts);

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
      toast.success(t('Seller registered successfully'));
      void vendorsQuery.refetch();
      if (created?.id) setSellerChoice(String(created.id));
      setNewSellerName('');
      setNewSellerPhone('');
      setShowQuickAddSeller(false);
    },
    onError: (err: unknown) => {
      toast.error(err instanceof ApiError ? err.message : t('Failed to create seller'));
    },
  });

  const numPrice = exactMoney(price);
  const numBrokerage = exactMoney(brokerage);
  const numTaxes = exactMoney(taxes);
  const numLegal = exactMoney(legalFees);
  const totalAcquisitionCost = numPrice
    .plus(numBrokerage)
    .plus(numTaxes)
    .plus(numLegal)
    .plus(legacyCost);
  const currentDraft = JSON.stringify({
    newProperty,
    title,
    location,
    fileReference,
    purchaseDate,
    sellerChoice,
    price,
    brokerage,
    taxes,
    legalFees,
    notes,
    newSellerName,
    newSellerPhone,
  });
  const [initialDraft] = useState(currentDraft);
  const dirty = currentDraft !== initialDraft;
  useUnsavedChanges(dirty);

  const isStep1Valid = Boolean(
    vendorId && !showQuickAddSeller && (isEdit || (newProperty && propertyConfirmed)),
  );
  const isStep2Valid = Boolean(
    title.trim().length >= 2 &&
    location.trim().length >= 2 &&
    fileReference.trim().length >= 2 &&
    purchaseDate &&
    vendorId &&
    numPrice.isFinite() &&
    numPrice.gt(0) &&
    numBrokerage.gte(0) &&
    numTaxes.gte(0) &&
    numLegal.gte(0),
  );

  const submitMutation = useMutation({
    mutationFn: () => {
      const payload = {
        unitId: isEdit ? initialUnitId || null : null,
        ...(!isEdit && newProperty ? { unit: newProperty } : {}),
        dealerId: initialDealerId || null,
        vendorId,
        title: title.trim(),
        location: location.trim(),
        purchaseDate,
        price: moneyPayload(numPrice),
        brokerage: moneyPayload(numBrokerage),
        taxes: moneyPayload(numTaxes),
        legalFees: moneyPayload(numLegal),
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
        <div className="pw-stepper" aria-label={t('Property purchase steps')}>
          <button
            type="button"
            className="pw-step-item"
            aria-current={step === 1 ? 'step' : undefined}
            disabled={submitMutation.isPending}
            onClick={() => setStep(1)}
          >
            <div className={`pw-step-badge ${step === 1 ? 'active' : 'completed'}`}>
              {step === 1 ? 1 : <Check size={16} />}
            </div>
            <div>
              <div className="pw-step-text-title">{t('1. Seller & property')}</div>
              <div className="pw-step-text-sub">{t('Seller, property & agreement')}</div>
            </div>
          </button>
          <div className={`pw-step-connector ${step === 2 ? 'active' : ''}`} />
          <button
            type="button"
            className="pw-step-item"
            aria-current={step === 2 ? 'step' : undefined}
            disabled={submitMutation.isPending || !isStep1Valid || !isStep2Valid}
            onClick={() => setStep(2)}
          >
            <div className={`pw-step-badge ${step === 2 ? 'active' : 'pending'}`}>2</div>
            <div>
              <div className="pw-step-text-title">{t('2. Review purchase')}</div>
              <div className="pw-step-text-sub">{t('Investment and notes')}</div>
            </div>
          </button>
        </div>
      }
      open
      onOpenChange={(open) => !open && onClose()}
      busy={submitMutation.isPending}
      beforeClose={async () => !submitMutation.isPending && (!dirty || (await confirmDiscard()))}
      title={t(isEdit ? 'Edit Property Purchase Draft' : 'New Property Purchase')}
      description={t('Record the seller, property and purchase agreement.')}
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
                  <span>{t('Seller / Landowner')}</span>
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
                    {t('+ Add New Seller')}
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
                      {t('Register New Seller Contact')}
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
                      placeholder={t('Seller full name')}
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
                      {createSellerMutation.isPending ? t('Saving...') : t('Save & Select Seller')}
                    </Button>
                  </div>
                </div>
              ) : (
                <select
                  className="pw-select"
                  aria-label={t('Seller / Landowner')}
                  value={vendorId}

                  onChange={(e) => setSellerChoice(e.target.value)}
                >
                  <option value="">{t('-- Choose Seller / Landowner --')}</option>
                  {vendorId && !sellerVendors.some((seller) => seller.id === vendorId) && (
                    <option value={vendorId}>
                      {String(
                        (project.data?.defaultSeller as Row)?.name ??
                          (record?.vendor as Row)?.name ??
                          t('Current project seller'),
                      )}
                    </option>
                  )}
                  {sellerVendors.map((s) => (
                    <option key={String(s.id)} value={String(s.id)}>
                      {`${String(s.name ?? '')} (${String(s.phone ?? 'No phone')}) [${String(s.category ?? '')}]`}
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
                <p className="muted">
                  {t(
                    'Enter the agreed purchase price. Set the demand price when you list the property for sale.',
                  )}
                </p>
                <SchemaForm
                  schema={propertySchema}
                  operationPath={projectRoot + '/units'}
                  initial={newProperty ?? undefined}
                  onChange={() => setPropertyConfirmed(false)}
                  label="Confirm property details"
                  footerNote="Property details will be saved with the purchase draft."
                  onSubmit={(values) => {
                    setNewProperty(values);
                    setPropertyConfirmed(true);
                    setTitle(String(values.number ?? ''));
                    setLocation(
                      [values.phase, values.block, values.sector, values.tower, values.floor]
                        .filter(Boolean)
                        .join(', ') || String(project.data?.location ?? 'Project Site'),
                    );
                  }}
                />
              </div>
            )}
            {/* Purchase title, location, agreement and date */}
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
                  <span>{t('Location / Site Details')}</span>
                  <span className="pw-req">*</span>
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
                  {t('Must be unique per seller and project')}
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
                <span>{t('Purchase price')}</span>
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
                {t('Amount owed to the seller when you post the purchase.')}
              </span>
            </div>

            <div className="pw-form-group">
              <label className="pw-label" htmlFor="purchase-brokerage">
                {t('Dealer commission')} ({currency})
              </label>
              <MoneyInput
                id="purchase-brokerage"
                disabled={isEdit && exactMoney(record?.brokerage).gt(0)}
                className="pw-input"
                value={brokerage}
                onValueChange={setBrokerage}
              />
              <small>
                {t('Enter the dealer commission for this purchase and note the dealer’s name.')}
              </small>
            </div>

            {/* Direct Taxes & Legal Fees */}
            <div className="pw-grid-2">
              <div className="pw-form-group">
                <label className="pw-label" htmlFor="purchase-taxes">
                  <span>
                    {t('Non-recoverable Taxes / Stamp Duty')} ({currency})
                  </span>
                </label>
                <MoneyInput
                  min="0"
                  step="any"
                  className="pw-input"
                  placeholder="0.00"
                  id="purchase-taxes"
                  disabled={isEdit && exactMoney(record?.taxes).gt(0)}
                  value={taxes}
                  onValueChange={setTaxes}
                />
              </div>

              <div className="pw-form-group">
                <label className="pw-label" htmlFor="purchase-legalFees">
                  <span>
                    {t('Legal & Documentation Fees')} ({currency})
                  </span>
                </label>
                <MoneyInput
                  min="0"
                  step="any"
                  className="pw-input"
                  placeholder="0.00"
                  id="purchase-legalFees"
                  disabled={isEdit && exactMoney(record?.legalFees).gt(0)}
                  value={legalFees}
                  onValueChange={setLegalFees}
                />
              </div>
            </div>
          </div>
        )}

        {/* ====================================================================
            STEP 2: REVIEW PURCHASE
            ==================================================================== */}
        {step === 2 && (
          <div className="pw-step-body">
            {legacyCost.gt(0) && (
              <p className="muted">
                {t('Historical direct costs')}: <Money value={legacyCost} />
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
                  'Optional notes regarding seller agreement, possession, or development plan...',
                )}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            {/* Grand Total Hero Banner */}
            <div className="pw-grand-total">
              <div>
                <div className="pw-grand-label">{t('Total Property Investment')}</div>
                <div className="pw-grand-sub">
                  {t('Purchase price + taxes, fees, commission and other property costs')}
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
                    setStep(1);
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
              {step === 1 ? (
                <Button
                  variant="primary"
                  disabled={!isStep1Valid || !isStep2Valid}
                  onClick={() => setStep(2)}
                >
                  {t('Continue to Next Step')}
                  <ArrowRight size={14} style={{ marginLeft: 6 }} />
                </Button>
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
                    : isEdit
                      ? t('Save Changes')
                      : t('Save Purchase Draft')}
                </Button>
              )}
            </div>
          </div>
        </SheetActions>
      </div>
    </SideSheet>
  );
}
