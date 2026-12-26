import { areaUnits, formatLandArea, landPreview, marlaStandards } from '../lib/land-area';
import { t, useLocale, localeCode } from '../lib/i18n';
import { Fragment, createContext, useContext, useEffect, useId, useState } from 'react';
import {
  Controller,
  FormProvider,
  useForm,
  useFormContext,
  type FieldErrors,
} from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, Trash2 } from 'lucide-react';
import { defaults, normalize, schemaType, validator } from '../lib/schema';
import { humanize, moneyFields } from '../lib/format';
import { Money } from './Money';
import { ratePerMarla } from '../lib/exact-money';
import { usePreferences } from '../stores/preferences';
import { MoneyInput } from './MoneyInput';
import { PurchaseCostSummary } from './PurchaseCostSummary';
import { PatternFormat } from 'react-number-format';
import type { JsonSchema, Row } from '../lib/types';
import { Button, ErrorState, ModalClose, SheetActions } from './ui';
import { RelationSelect, relationPaths } from './RelationSelect';
import { Select } from './Select';
import { useUnsavedChanges } from '../hooks/use-unsaved';
import { validationDetails } from '../lib/error-messages';
import { fieldLabels, guidanceFor, imagePurpose } from '../lib/form-guidance';
import { ImageUpload } from './ImageUpload';
import { ImageGalleryUpload } from './ImageGalleryUpload';
import { FeatureEditor } from './FeatureEditor';
import { currencies, timezones } from '../lib/project-options';
import { verificationErrors } from '../lib/ownership';
import { formatPhone, isValidPhone } from '../lib/phone';
import { OwnershipGuide } from './OwnershipVerification';
import { PlotCapacityNotice } from './PlotCapacityNotice';
import { ProjectSellerField } from './ProjectSellerField';
const Guidance = createContext({ path: '', uploading: (_key: string, _busy: boolean) => {} });
function messageAt(errors: FieldErrors, path: string) {
  let current: unknown = errors;
  for (const key of path.split('.'))
    current =
      current && typeof current === 'object'
        ? (current as Record<string, unknown>)[key]
        : undefined;
  return current && typeof current === 'object' && 'message' in current
    ? String(current.message ?? '')
    : undefined;
}
export function SchemaField({
  name,
  schema,
  label,
  required,
  entityId,
  disabled,
}: {
  name: string;
  schema: JsonSchema;
  label?: string;
  required?: boolean;
  entityId?: string;
  disabled?: boolean;
}) {
  useLocale();
  const form = useFormContext<Row>();
  const guidance = useContext(Guidance);
  const type = schemaType(schema);
  const parts = name.split('.');
  const fieldKey = /^\d+$/.test(parts.at(-1)!) ? parts.at(-2)! : parts.at(-1)!;
  const propertyForm = /\/units(?:\/|$)/.test(guidance.path);
  const inventoryPrice = fieldKey === 'price' && propertyForm;
  const currency = usePreferences(s => s.currency);
  const rate = inventoryPrice ? ratePerMarla(form.watch('price'), form.watch('size'), form.watch('measurementUnit')) : null;
  const hint =
    (fieldKey === 'type' && !propertyForm) || (fieldKey === 'charges' && !propertyForm)
      ? undefined
      : guidanceFor(fieldKey, guidance.path);
  const fieldLabel = t(
    label ??
      (inventoryPrice ? 'Total demand price' : undefined) ??
      (name.startsWith('nonPlotAreas.') && fieldKey === 'name' ? 'Wastage reason' : undefined) ??
      (name.startsWith('nonPlotAreas.') && fieldKey === 'area' ? 'Wastage area' : undefined) ??
      (fieldKey === 'price' && guidance.path.includes('/property-purchases')
        ? 'Purchase price'
        : undefined) ??
      (fieldKey === 'vendorId' && guidance.path.includes('/property-purchases')
        ? 'Seller (purchase)'
        : undefined) ??
      (fieldKey === 'charges' && guidance.path.includes('/transfers')
        ? 'Transfer fee'
        : undefined) ??
      (fieldKey === 'features' && !propertyForm ? 'Project features' : undefined) ??
      (fieldKey === 'photoId' && /\/customers(?:\/|$)/.test(guidance.path)
        ? 'Member photo'
        : undefined) ??
      (fieldKey === 'code' && !/^\/projects(?:\/\{projectId\})?$/.test(guidance.path)
        ? 'Code'
        : fieldKey === 'type' && !propertyForm
          ? 'Type'
          : fieldKey === 'charges' && !propertyForm
            ? 'Fees'
            : fieldKey === 'amount' && !guidance.path.endsWith('/payments')
              ? 'Amount'
              : fieldLabels[fieldKey]) ??
      humanize(fieldKey),
  );
  const placeholder = hint ? t(hint[0]) : t('Enter {field}', { field: fieldLabel });
  const help =
    propertyForm && propertyLocationFields.has(fieldKey)
      ? undefined
      : inventoryPrice ? 'Total asking price for this property.' : (hint?.[1] ?? schema.description);
  const method = form.watch('method');
  const propertyType = form.watch('type');
  const clearanceStatus = form.watch('verification.clearanceStatus');
  const identityType = form.watch('identityType') ?? 'CNIC';
  const portalEmailRequired =
    fieldKey === 'email' &&
    /\/customers(?:\/|$)/.test(guidance.path) &&
    form.watch('portalAccessEnabled') !== false;
  const error = messageAt(form.formState.errors, name);
  const id = 'field-' + name;
  if (fieldKey === 'seller' && /^\/projects(?:\/\{projectId\})?$/.test(guidance.path))
    return (
      <div className="form-field" style={{ gridColumn: '1 / -1' }}>
        <ProjectSellerField name={name} disabled={disabled} />
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
      </div>
    );
  if (
    fieldKey === 'receivingAccountId' ||
    fieldKey === 'featureImages' ||
    (fieldKey === 'charges' && propertyForm) ||
    (fieldKey === 'measurementUnit' && propertyForm) ||
    (fieldKey === 'plotAreaUnit' && guidance.path.startsWith('/projects')) ||
    (name.startsWith('verification.') &&
      (((fieldKey === 'clearanceReference' || fieldKey === 'clearanceValidUntil') &&
        clearanceStatus !== 'VERIFIED') ||
        (fieldKey === 'clearanceReason' && clearanceStatus !== 'NOT_REQUIRED'))) ||
    (fieldKey === 'typeDetails' && propertyType !== 'OTHER') ||
    (fieldKey === 'methodDetails' && method !== 'OTHER')
  )
    return null;
  if (fieldKey === 'size' && propertyForm) {
    const unitName = parts.slice(0, -1).concat('measurementUnit').join('.');
    return (
      <div className="form-field">
        <label htmlFor={id}>
          {fieldLabel}
          {required && <span className="required"> *</span>}
        </label>
        <div className="area-input">
          <Controller
            name={name}
            control={form.control}
            render={({ field }) => (
              <input
                {...field}
                id={id}
                value={String(field.value ?? '')}
                inputMode="decimal"
                placeholder={t('e.g. 5')}
                aria-invalid={!!error}
                disabled={disabled}
              />
            )}
          />
          <Controller
            name={unitName}
            control={form.control}
            render={({ field }) => (
              <Select
                value={String(field.value ?? '')}
                onChange={field.onChange}
                aria-label={t('Area unit')}
                disabled={disabled}
                placeholder={t('Area unit')}
                options={['marla', 'kanal', 'sq ft', 'sq yd', 'sq m', 'acre', 'hectare'].map(
                  (value) => ({ value, label: humanize(value) }),
                )}
              />
            )}
          />
        </div>
        {hint && <small>{t(hint[1])}</small>}
        {(error || messageAt(form.formState.errors, unitName)) && (
          <p className="field-error" role="alert">
            {error ?? messageAt(form.formState.errors, unitName)}
          </p>
        )}
      </div>
    );
  }
  if (fieldKey === 'purchasedArea' && guidance.path.startsWith('/projects')) {
    return (
      <div className="form-field">
        <label htmlFor={id}>{fieldLabel}</label>
        <div className="area-input">
          <Controller
            name={name}
            control={form.control}
            render={({ field }) => (
              <input
                {...field}
                id={id}
                value={String(field.value ?? '')}
                inputMode="decimal"
                aria-invalid={!!error}
                disabled={disabled}
                placeholder={t('e.g. 100')}
              />
            )}
          />
          <Controller
            name="plotAreaUnit"
            control={form.control}
            render={({ field }) => (
              <Select
                value={String(field.value ?? '')}
                options={areaUnits}
                aria-label={t('Area unit')}
                disabled={disabled}
                onChange={(unit) => {
                  const previous = String(field.value ?? '');
                  const entries = form.getValues('nonPlotAreas');
                  if (previous && Array.isArray(entries) && entries.length) {
                    form.setValue(
                      'nonPlotAreas',
                      entries.map((entry) => ({ ...entry, unit: entry.unit ?? previous })),
                      { shouldDirty: true },
                    );
                  }
                  field.onChange(unit);
                }}
              />
            )}
          />
        </div>
        {hint && <small>{t(hint[1])}</small>}
        {(error || messageAt(form.formState.errors, 'plotAreaUnit')) && (
          <p className="field-error" role="alert">
            {error ?? messageAt(form.formState.errors, 'plotAreaUnit')}
          </p>
        )}
      </div>
    );
  }
  if (fieldKey === 'marlaSquareFeet' || (fieldKey === 'unit' && name.startsWith('nonPlotAreas.'))) {
    const isStandard = fieldKey === 'marlaSquareFeet';
    return (
      <div className="form-field">
        <label htmlFor={id}>{t(isStandard ? 'Square feet per marla' : 'Wastage unit')}</label>
        <Controller
          name={name}
          control={form.control}
          render={({ field }) =>
            isStandard ? (
              <>
                <input
                  id={id}
                  list="marla-sizes"
                  inputMode="decimal"
                  placeholder="Choose or type a custom value"
                  value={String(field.value ?? '')}
                  disabled={disabled}
                  onChange={field.onChange}
                />
                <datalist id="marla-sizes">
                  {marlaStandards.map((v) => (
                    <option key={v} value={v} />
                  ))}
                </datalist>
              </>
            ) : (
              <Select
                id={id}
                value={String(field.value ?? form.getValues('plotAreaUnit') ?? '')}
                options={areaUnits}
                disabled={disabled}
                onChange={field.onChange}
              />
            )
          }
        />
        {isStandard && (
          <small>{t('225, 250, 270, 272.25 or a custom value up to four decimal places.')}</small>
        )}
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
      </div>
    );
  }
  if (fieldKey === 'photoId' || fieldKey === 'proofImageId' || fieldKey === 'logoId')
    return (
      <Controller
        name={name}
        control={form.control}
        render={({ field }) => (
          <div className="form-field form-full">
            <ImageUpload
              value={String(field.value ?? '')}
              onChange={field.onChange}
              purpose={
                fieldKey === 'logoId'
                  ? 'PROJECT_LOGO'
                  : fieldKey === 'proofImageId'
                    ? 'PAYMENT'
                    : imagePurpose(guidance.path)
              }
              label={fieldLabel}
              required={
                required ||
                (fieldKey === 'proofImageId' &&
                  !!method &&
                  !['CASH', 'CHEQUE'].includes(String(method)))
              }
              disabled={disabled}
              onBusy={(b) => guidance.uploading(name, b)}
            />
            {hint && <small>{t(hint[1])}</small>}
            {error && (
              <p className="field-error" role="alert">
                {error}
              </p>
            )}
          </div>
        )}
      />
    );
  if (fieldKey === 'photoIds')
    return (
      <Controller
        name={name}
        control={form.control}
        render={({ field }) => (
          <div className="form-field form-full">
            <ImageGalleryUpload
              value={Array.isArray(field.value) ? field.value : []}
              onChange={field.onChange}
              purpose={imagePurpose(guidance.path)}
              label={propertyForm ? 'Property photos' : 'Project photos'}
              disabled={disabled}
              onBusy={(busy) => guidance.uploading(name, busy)}
            />
            {error && (
              <p className="field-error" role="alert">
                {error}
              </p>
            )}
          </div>
        )}
      />
    );
  if (fieldKey === 'features')
    return (
      <FeatureEditor
        purpose={propertyForm ? 'FEATURE' : 'PROJECT'}
        name={name}
        disabled={disabled}
        onBusy={guidance.uploading}
      />
    );
  if (type === 'object')
    return (
      <fieldset
        className={'form-section' + (fieldKey === 'verification' ? ' verification-fields' : '')}
      >
        <legend>{fieldLabel}</legend>
        {fieldKey === 'verification' && (
          <OwnershipGuide compact possession={guidance.path.includes('/possessions')} />
        )}
        <div className="form-grid">
          {Object.entries(schema.properties ?? {}).map(([key, child]) => (
            <SchemaField
              key={key}
              name={`${name}.${key}`}
              schema={child}
              required={schema.required?.includes(key)}
              entityId={entityId}
              disabled={disabled}
            />
          ))}
        </div>
      </fieldset>
    );
  if (fieldKey === 'permissions' && schema.items?.enum)
    return (
      <Controller
        name={name}
        control={form.control}
        render={({ field }) => {
          const chosen = Array.isArray(field.value) ? field.value : [];
          return (
            <fieldset className="form-section">
              <legend>Permissions</legend>
              <div className="permissions-grid">
                {schema.items?.enum
                  ?.map((v) => String(v))
                  .map((v) => (
                    <label key={v}>
                      <input
                        type="checkbox"
                        disabled={disabled}
                        checked={chosen.includes(v)}
                        onChange={(e) =>
                          field.onChange(
                            e.target.checked ? [...chosen, v] : chosen.filter((k) => k !== v),
                          )
                        }
                      />
                      {humanize(v)}
                    </label>
                  ))}
              </div>
            </fieldset>
          );
        }}
      />
    );
  if (type === 'array')
    return (
      <Controller
        name={name}
        control={form.control}
        render={({ field }) => {
          const items = Array.isArray(field.value) ? field.value : [];
          return (
            <fieldset className="form-section">
              <legend>
                {fieldLabel}
                {fieldKey === 'projectIds' ? ' ' + t('(optional)') : required ? ' *' : ''}
              </legend>
              {fieldKey === 'projectIds' && (
                <p className="muted">
                  {t(
                    'Choose projects now or assign them later using Change access. Until then this user cannot open any project.',
                  )}
                </p>
              )}
              {hint && <p className="muted">{t(hint[1])}</p>}
              {items.map((_, index) => (
                <div className="array-item" key={index}>
                  <div className="array-fields">
                    {schemaType(schema.items ?? {}) === 'object' ? (
                      Object.entries(schema.items?.properties ?? {}).map(([key, child]) => (
                        <SchemaField
                          key={key}
                          name={`${name}.${index}.${key}`}
                          schema={child}
                          required={schema.items?.required?.includes(key)}
                          disabled={disabled}
                        />
                      ))
                    ) : (
                      <SchemaField
                        name={`${name}.${index}`}
                        label={`${humanize(fieldKey)} ${index + 1}`}
                        schema={schema.items ?? { type: 'string' }}
                        disabled={disabled}
                      />
                    )}
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={t('Remove {0} {1}', {
                      '0': fieldKey === 'nonPlotAreas' ? 'wastage' : humanize(fieldKey),
                      '1': index + 1,
                    })}
                    onClick={() => field.onChange(items.filter((_, i) => i !== index))}
                    disabled={disabled}
                  >
                    <Trash2 size={16} />
                  </Button>
                </div>
              ))}
              <Button
                type="button"
                variant="secondary"
                size="small"
                onClick={() =>
                  field.onChange([
                    ...items,
                    fieldKey === 'nonPlotAreas'
                      ? {
                          ...(defaults(schema.items ?? {}) as Row),
                          unit: form.getValues('plotAreaUnit'),
                        }
                      : defaults(schema.items ?? {}),
                  ])
                }
                disabled={disabled || items.length >= (schema.maxItems ?? 100)}
              >
                <Plus size={14} />
                {fieldKey === 'nonPlotAreas'
                  ? t('Add wastage')
                  : fieldKey === 'projectIds'
                    ? t('Add project')
                    : fieldKey === 'roleIds'
                      ? t('Add role')
                      : t('Add') + ' ' + humanize(fieldKey)}
              </Button>
              {error && <p className="field-error">{error}</p>}
            </fieldset>
          );
        }}
      />
    );
  return (
    <div
      className={
        'form-field ' +
        (type === 'boolean'
          ? 'form-check'
          : /notes|reason|comment|body|address/.test(fieldKey)
            ? 'form-full'
            : '')
      }
    >
      <label htmlFor={id}>
        {fieldLabel}{inventoryPrice && ' (' + currency + ')'}
        {(required || portalEmailRequired) && <span className="required"> *</span>}
      </label>
      <Controller
        name={name}
        control={form.control}
        render={({ field }) => {
          if (fieldKey === 'currency' || fieldKey === 'timezone') {
            const options = fieldKey === 'currency' ? currencies : timezones;
            const current = String(field.value ?? '');
            const names = new Intl.DisplayNames([localeCode()], { type: 'currency' });
            return (
              <Select
                {...field}
                id={id}
                value={current}
                disabled={disabled}
                aria-invalid={!!error}
                aria-describedby={hint ? id + '-help' : undefined}
                placeholder={`${t('Choose')} ${fieldLabel}`}
                options={[
                  ...(current && !options.includes(current)
                    ? [{ value: current, label: current }]
                    : []),
                  ...options.map((option) => ({
                    value: option,
                    label:
                      fieldKey === 'currency'
                        ? `${option} — ${names.of(option) ?? option}`
                        : option.replaceAll('_', ' '),
                  })),
                ]}
              />
            );
          }
          if (type === 'boolean')
            return (
              <input
                id={id}
                type="checkbox"
                checked={Boolean(field.value)}
                onChange={(e) => field.onChange(e.target.checked)}
                aria-describedby={hint ? id + '-help' : undefined}
                aria-invalid={!!error}
                disabled={disabled}
              />
            );
          if (fieldKey === 'identity' && identityType === 'CNIC')
            return (
              <PatternFormat
                id={id}
                name={field.name}
                getInputRef={field.ref}
                onBlur={field.onBlur}
                value={String(field.value ?? '')}
                valueIsNumericString
                format="#####-#######-#"
                mask="_"
                inputMode="numeric"
                placeholder="35202-1234567-1"
                disabled={disabled}
                aria-invalid={!!error}
                onValueChange={(v, source) => {
                  if (source.source === 'event') field.onChange(v.value);
                }}
              />
            );
          if (fieldKey === 'phone' || fieldKey === 'secondaryPhone')
            return (
              <input
                id={id}
                name={field.name}
                ref={field.ref}
                onBlur={field.onBlur}
                type="tel"
                inputMode="tel"
                maxLength={
                  /^\/projects(?:\/\{projectId\})?$/.test(guidance.path)
                    ? (schema.maxLength ?? 30)
                    : 15
                }
                value={String(field.value ?? '')}
                placeholder="0300-1234567"
                disabled={disabled}
                aria-invalid={!!error}
                onChange={(event) =>
                  field.onChange(
                    /^\/projects(?:\/\{projectId\})?$/.test(guidance.path)
                      ? event.target.value
                      : formatPhone(event.target.value),
                  )
                }
                style={{ fontFamily: 'monospace', letterSpacing: '0.04em' }}
              />
            );
          if (moneyFields.test(fieldKey) && !schema.enum)
            return (
              <MoneyInput
                id={id}
                name={field.name}
                ref={field.ref}
                value={String(field.value ?? '')}
                onValueChange={field.onChange}
                onBlur={field.onBlur}
                disabled={disabled}
                aria-invalid={!!error}
                placeholder={placeholder}
              />
            );
          if (schema.enum)
            return (
              <Select
                {...field}
                onChange={(value) => {
                  field.onChange(value);
                  if (fieldKey === 'identityType') {
                    form.setValue('identity', '');
                    form.clearErrors('identity');
                  }
                  if (fieldKey === 'clearanceStatus') {
                    for (const key of [
                      'clearanceReference',
                      'clearanceValidUntil',
                      'clearanceReason',
                    ]) {
                      form.setValue('verification.' + key, undefined);
                      form.clearErrors('verification.' + key);
                    }
                  }
                  if (value !== 'OTHER') {
                    if (fieldKey === 'type' && propertyForm)
                      form.setValue('typeDetails', undefined);
                    if (fieldKey === 'method') form.setValue('methodDetails', undefined);
                  }
                }}
                value={String(field.value ?? '')}
                id={id}
                disabled={disabled}
                aria-invalid={!!error}
                placeholder={`${t('Choose')} ${humanize(fieldKey).toLowerCase()}`}
                options={schema.enum.map((value) => ({
                  value: String(value),
                  label: humanize(String(value)),
                }))}
              />
            );
          if (relationPaths[fieldKey])
            return (
              <RelationSelect
                id={id}
                name={fieldKey}
                value={String(field.value ?? '')}
                onChange={field.onChange}
                entityId={entityId}
                roleFilter={
                  fieldKey === 'vendorId' && guidance.path.includes('/property-purchases')
                    ? 'SELLER'
                    : undefined
                }
                statusFilter={
                  fieldKey === 'bookingId' &&
                  /\/(transfers|possessions)(?:\/|$)/.test(guidance.path)
                    ? 'CONFIRMED'
                    : undefined
                }
                disabled={disabled}
              />
            );
          if (/notes|reason|comment|body|address/.test(fieldKey))
            return (
              <textarea
                {...field}
                value={String(field.value ?? '')}
                id={id}
                placeholder={placeholder}
                aria-describedby={hint ? id + '-help' : undefined}
                rows={fieldKey === 'body' ? 6 : 3}
                disabled={disabled}
                aria-invalid={!!error}
              />
            );
          const inputType = /password/i.test(fieldKey)
            ? 'password'
            : schema.format === 'email'
              ? 'email'
              : schema.format === 'date'
                ? 'date'
                : schema.format === 'date-time'
                  ? 'datetime-local'
                  : ['number', 'integer'].includes(type)
                    ? 'number'
                    : 'text';
          const value =
            schema.format === 'date-time' &&
            typeof field.value === 'string' &&
            field.value.endsWith('Z')
              ? new Date(
                  new Date(field.value).getTime() -
                    new Date(field.value).getTimezoneOffset() * 60000,
                )
                  .toISOString()
                  .slice(0, 16)
              : String(field.value ?? '');
          return (
            <input
              {...field}
              onChange={(event) => {
                field.onChange(event);
              }}
              value={value}
              id={id}
              type={inputType}
              placeholder={placeholder}
              aria-describedby={help ? id + '-help' : undefined}
              step={type === 'integer' ? 1 : 'any'}
              inputMode={
                /amount|price|percent|charges|debit|credit|size|deduction/i.test(fieldKey)
                  ? 'decimal'
                  : undefined
              }
              autoComplete={inputType === 'password' ? 'new-password' : 'off'}
              disabled={disabled}
              aria-invalid={!!error}
            />
          );
        }}
      />
      {help && <small id={id + '-help'}>{t(help)}</small>}
      {rate && <small>{t('Rate per marla')} <Money value={rate} showWords={false}/></small>}
      {schema.format === 'date-time' && (
        <small>{t('Enter time in this device’s local timezone.')}</small>
      )}
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
export const propertyAttachmentFields = new Set([
  'features',
  'featureImages',
  'photoId',
  'photoIds',
]);
const propertyLocationFields = new Set(['phase', 'block', 'tower', 'sector', 'floor']);

export function SchemaForm({
  schema,
  initial,
  onSubmit,
  onChange,
  busy,
  error,
  entityId,
  label = 'Review changes',
  footerNote = 'Changes are saved after server confirmation.',
  locked = false,
  submitDisabled = false,
  operationPath = '',
  propertyStep,
  onPropertyStep,
  dismissible,
}: {
  schema: JsonSchema;
  operationPath?: string;
  initial?: Row;
  onSubmit: (values: Row) => void;
  onChange?: () => void;
  busy?: boolean;
  error?: unknown;
  entityId?: string;
  label?: string;
  footerNote?: string;
  locked?: boolean;
  submitDisabled?: boolean;
  propertyStep?: 'details' | 'attachments';
  onPropertyStep?: (step: 'details' | 'attachments') => void;
  dismissible?: boolean;
}) {
  useLocale();
  const formId = useId();
  const FormActions = dismissible ? SheetActions : Fragment;
  const [uploads, setUploads] = useState<Record<string, boolean>>({});
  const customerCreate = operationPath.endsWith('/customers') && !!schema.properties?.identity;
  const customerForm =
    /\/customers(?:\/\{id\})?$/.test(operationPath) &&
    Boolean(schema.properties?.portalAccessEnabled);
  const baseSchema: JsonSchema = schema.properties?.photoIds
    ? {
        ...schema,
        properties: Object.fromEntries(
          Object.entries(schema.properties).filter(([key]) => key !== 'photoId'),
        ),
      }
    : schema;
  const formSchema = baseSchema;
  const projectLandForm =
    !!formSchema.properties?.purchasedArea &&
    /^\/projects(?:\/\{projectId\})?$/.test(operationPath);
  const uploading = Object.values(uploads).some(Boolean);
  const [attemptError, setAttemptError] = useState<unknown>();
  const resolver = zodResolver(
    z.preprocess(
      (value) => {
        if (operationPath === '/projects/{projectId}' && value && typeof value === 'object')
          value = Object.fromEntries(
            Object.entries(value).map(([key, entry]) => [
              key,
              typeof entry === 'string' ? entry.trim() : entry,
            ]),
          );
        const normalized = normalize(formSchema, value) as Row;
        if (operationPath === '/projects/{projectId}' && value && typeof value === 'object') {
          for (const key of ['address', 'phone', 'email'])
            if (formSchema.properties?.[key] && (value as Row)[key] === '') normalized[key] = '';
        }
        return normalized;
      },
      validator(formSchema).superRefine((value, ctx) => {
        if (!projectLandForm) return;
        const land = value as Row;
        const preview = landPreview(land);
        if (preview.error)
          ctx.addIssue({ code: 'custom', path: [preview.field], message: t(preview.error) });
        if (land.plannedPlotCount != null || land.plannedPlotArea != null) {
          if (land.plannedPlotCount == null || land.plannedPlotArea == null || !land.plotAreaUnit)
            ctx.addIssue({
              code: 'custom',
              path: ['plannedPlotArea'],
              message: t('Enter planned plot count, planned area and area unit together.'),
            });
        }
      }),
    ) as z.ZodType<Row, Row>,
  );
  const form = useForm<Row>({
    resolver,
    defaultValues: {
      ...(defaults(formSchema) as Row),
      ...(operationPath === '/projects'
        ? { plotAreaUnit: 'marla', printLogo: true, printProjectName: true }
        : {}),
      ...(formSchema.properties?.measurementUnit ? { measurementUnit: 'marla' } : {}),
      ...(customerForm ? { portalAccessEnabled: true } : {}),
      ...initial,
      ...(formSchema.properties?.seller && initial?.defaultSellerId
        ? { seller: { id: initial.defaultSellerId } }
        : {}),
      ...(schema.properties?.photoIds
        ? {
            photoIds: Array.isArray(initial?.photoIds)
              ? initial.photoIds
              : initial?.photoId
                ? [initial.photoId]
                : [],
          }
        : {}),
    },
  });
  useEffect(() => {
    if (!onChange) return;
    const subscription = form.watch(() => onChange());
    return () => subscription.unsubscribe();
  }, [form, onChange]);
  useEffect(() => {
    for (const detail of validationDetails(error))
      if (detail.path.length) form.setError(detail.path.join('.'), { message: detail.message });
  }, [error, form]);
  useUnsavedChanges(form.formState.isDirty || uploading);
  const fields = Object.entries(formSchema.properties ?? {}).filter(
    ([key]) => !customerCreate || !['password', 'confirmPassword'].includes(key),
  );
  const renderFields = (entries: typeof fields) =>
    entries.map(([key, field]) => (
      <SchemaField
        key={key}
        name={key}
        schema={field}
        required={
          formSchema.required?.includes(key) &&
          !(
            operationPath === '/projects/{projectId}' && ['address', 'phone', 'email'].includes(key)
          )
        }
        entityId={entityId}
        disabled={busy || locked || uploading}
      />
    ));
  function validatePropertyType(values: Row) {
    if (/\/units(?:\/|$)/.test(operationPath) && values.type === 'OTHER' && !values.typeDetails) {
      form.setError('typeDetails', { message: t('Describe the property type.') });
      form.setFocus('typeDetails');
      return false;
    }
    return true;
  }
  return (
    <Guidance.Provider
      value={{
        path: operationPath,
        uploading: (key, value) => setUploads((s) => ({ ...s, [key]: value })),
      }}
    >
      <FormProvider {...form}>
        <form
          id={formId}
          onSubmit={
            propertyStep === 'details'
              ? async (event) => {
                  event.preventDefault();
                  if (uploading || locked || submitDisabled) return;
                  const detailNames = fields
                    .filter(([key]) => !propertyAttachmentFields.has(key))
                    .map(([key]) => key);
                  if (
                    (await form.trigger(detailNames, { shouldFocus: true })) &&
                    validatePropertyType(form.getValues())
                  )
                    onPropertyStep?.('attachments');
                }
              : form.handleSubmit(
                  (v) => {
                    setAttemptError(undefined);
                    if (uploading || locked || submitDisabled) return;
                    if (formSchema.properties?.verification) {
                      const issues = verificationErrors(
                        v.verification,
                        Object.keys(formSchema.properties.verification.properties ?? {}),
                      );
                      if (issues.length) {
                        for (const [key, message] of issues)
                          form.setError('verification.' + key, { message });
                        form.setFocus('verification.' + issues[0]![0]);
                        return;
                      }
                    }
                    if (
                      customerCreate &&
                      (v.identityType ?? 'CNIC') === 'CNIC' &&
                      !/^\d{13}$/.test(String(v.identity ?? '').replace(/[ -]/g, ''))
                    ) {
                      form.setError('identity', { message: t('Enter all 13 digits of the CNIC.') });
                      return;
                    }
                    if (customerCreate && !isValidPhone(v.phone)) {
                      form.setError('phone', {
                        message: t('Enter a valid mobile phone number, for example 0300-1234567.'),
                      });
                      return;
                    }
                    if (customerCreate && v.secondaryPhone && !isValidPhone(v.secondaryPhone)) {
                      form.setError('secondaryPhone', {
                        message: t(
                          'Enter a valid secondary phone number, for example 0300-7654321.',
                        ),
                      });
                      return;
                    }
                    if (
                      customerForm &&
                      v.portalAccessEnabled !== false &&
                      !String(v.email ?? '').trim()
                    ) {
                      form.setError('email', {
                        message: t('Email is required when customer portal access is enabled.'),
                      });
                      form.setFocus('email');
                      return;
                    }
                    if (!validatePropertyType(v)) return;
                    if (v.method === 'OTHER' && !v.methodDetails) {
                      form.setError('methodDetails', {
                        message: t('Describe how this payment was made.'),
                      });
                      return;
                    }
                    if (
                      operationPath.endsWith('/payments') &&
                      !['CASH', 'CHEQUE'].includes(String(v.method)) &&
                      !v.proofImageId
                    ) {
                      form.setError('proofImageId', {
                        message: t('Upload a payment proof image for non-cash payments.'),
                      });
                      return;
                    }
                    if (
                      operationPath.endsWith('/payments') &&
                      ['BANK_TRANSFER', 'CHEQUE'].includes(String(v.method)) &&
                      !String(v.transactionReference ?? '').trim()
                    ) {
                      form.setError('transactionReference', {
                        message: t('Enter the cheque number or bank transaction ID.'),
                      });
                      return;
                    }
                    try {
                      const normalized = normalize(schema, v) as Row;
                      if (/\/units(?:\/|$)/.test(operationPath)) delete normalized.charges;
                      if (operationPath === '/projects/{projectId}')
                        for (const key of [
                          'licenseNumber',
                          'ntn',
                          'registrationNumber',
                          'noticeBank',
                          'noticeAccountTitle',
                          'noticeAccount',
                          'noticeIban',
                          'address',
                          'email',
                          'phone',
                        ])
                          if (formSchema.properties?.[key] && form.getValues(key) === '')
                            normalized[key] = '';
                      onSubmit(normalized);
                    } catch (e) {
                      setAttemptError(e);
                    }
                  },
                  (errors) => {
                    if (
                      propertyStep === 'attachments' &&
                      Object.keys(errors).some((key) => !propertyAttachmentFields.has(key))
                    )
                      onPropertyStep?.('details');
                  },
                )
          }
          noValidate
        >
          {propertyStep ? (
            <>
              <div hidden={propertyStep !== 'details'}>
                <section className="property-sheet-section">
                  <h3 tabIndex={-1} data-sheet-focus={propertyStep === 'details' ? '' : undefined}>
                    {t('Property details')}
                  </h3>
                  <div className="form-grid">
                    {operationPath.endsWith('/units') && <PlotCapacityNotice />}
                    {renderFields(
                      fields.filter(
                        ([key]) =>
                          !propertyAttachmentFields.has(key) && !propertyLocationFields.has(key),
                      ),
                    )}
                  </div>
                </section>
                <section className="property-sheet-section">
                  <h3>{t('Location')}</h3>
                  <div className="form-grid">
                    {renderFields(fields.filter(([key]) => propertyLocationFields.has(key)))}
                  </div>
                </section>
              </div>
              <div hidden={propertyStep !== 'attachments'}>
                <section className="property-sheet-section">
                  <h3
                    tabIndex={-1}
                    data-sheet-focus={propertyStep === 'attachments' ? '' : undefined}
                  >
                    {t('Features & photos')}
                  </h3>
                  <div className="form-grid">
                    {renderFields(fields.filter(([key]) => propertyAttachmentFields.has(key)))}
                  </div>
                </section>
              </div>
            </>
          ) : (
            <div className="form-grid">
              {operationPath.endsWith('/units') && <PlotCapacityNotice />}
              {operationPath === '/projects/{projectId}' && entityId && (
                <PlotCapacityNotice projectId={String(entityId)} />
              )}
              {operationPath.includes('/property-purchases') && <PurchaseCostSummary />}
              {renderFields(fields)}
              {projectLandForm && <LandPreview initial={initial} />}
              {customerCreate && form.watch('portalAccessEnabled') !== false && (
                <fieldset className="form-section">
                  <legend>{t('Member portal login')}</legend>
                  <p className="muted">
                    {t(
                      'A secure password is generated automatically. The member ID, login email and password are emailed to the member. Check their email address before saving.',
                    )}
                  </p>
                </fieldset>
              )}
            </div>
          )}
          {error || attemptError ? <ErrorState error={error ?? attemptError} /> : null}
          <FormActions>
            <div className="form-footer">
              {propertyStep === 'attachments' ? (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={busy || uploading}
                  onClick={() => onPropertyStep?.('details')}
                >
                  {t('Back')}
                </Button>
              ) : dismissible ? (
                <ModalClose asChild>
                  <Button type="button" variant="secondary" disabled={busy || uploading}>
                    {t('Cancel')}
                  </Button>
                </ModalClose>
              ) : (
                <span>{t(footerNote)}</span>
              )}
              <Button type="submit" form={formId} busy={busy || uploading} disabled={locked || submitDisabled}>
                {t(propertyStep === 'details' ? 'Continue' : label)}
              </Button>
            </div>
          </FormActions>
        </form>
      </FormProvider>
    </Guidance.Provider>
  );
}

function LandPreview({ initial }: { initial?: Row }) {
  const form = useFormContext<Row>();
  const preview = landPreview(form.watch(), initial);
  if (!preview.unit) return null;
  return (
    <section
      className="plot-capacity-values form-full"
      aria-label={t('Land area preview')}
      aria-live="polite"
    >
      <div>
        <span>{t('Total wastage')}</span>
        <b>{formatLandArea(preview.wastage, preview.unit)}</b>
      </div>
      <div>
        <span>{t('Wastage (%)')}</span>
        <b>{preview.percentage}%</b>
      </div>
      <div>
        <span>{t('Net saleable area')}</span>
        <b>{formatLandArea(preview.net, preview.unit)}</b>
      </div>
      {preview.remaining != null && (
        <div>
          <span>{t('Remaining available area')}</span>
          <b>{formatLandArea(preview.remaining, preview.unit)}</b>
        </div>
      )}
    </section>
  );
}
