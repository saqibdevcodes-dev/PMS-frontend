import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useFormContext } from 'react-hook-form';
import { allPages } from '../lib/pages';
import { t } from '../lib/i18n';
import type { Row } from '../lib/types';
import { Button, ErrorState } from './ui';

export function ProjectSellerField({ name, disabled }: { name: string; disabled?: boolean }) {
  const form = useFormContext<Row>();
  const value = form.watch(name) as { id?: string; name?: string; phone?: string } | null;
  const [mode, setMode] = useState(value?.name ? 'new' : 'existing');
  const sellers = useQuery({
    queryKey: ['project-sellers'],
    queryFn: ({ signal }) => allPages<Row>('/project-sellers', signal),
  });
  const set = (next: typeof value) =>
    form.setValue(name, next, { shouldDirty: true, shouldValidate: form.formState.isSubmitted });
  const fieldError = (key: string) =>
    form.getFieldState(`${name}.${key}`, form.formState).error?.message;
  return (
    <fieldset className="form-section" disabled={disabled}>
      <legend>{t('Project Seller (purchase)')}</legend>
      <p className="muted">
        {t(
          'Choose the seller (purchase) of this project’s land. New purchases use this seller (purchase) by default.',
        )}
      </p>
      <div className="form-field">
        <label htmlFor="project-seller-mode">{t('Seller (purchase) contact')}</label>
        <select
          id="project-seller-mode"
          value={mode}
          onChange={(event) => {
            setMode(event.target.value);
            set(event.target.value === 'new' ? { name: '', phone: '' } : null);
          }}
        >
          <option value="existing">{t('Select an existing seller (purchase)')}</option>
          <option value="new">{t('Add a new seller (purchase)')}</option>
        </select>
      </div>
      {mode === 'new' ? (
        <div className="form-grid">
          <div className="form-field">
            <label htmlFor="project-seller-name">{t('Seller (purchase) name')}</label>
            <input
              id="project-seller-name"
              value={value?.name ?? ''}
              onChange={(event) => set({ name: event.target.value, phone: value?.phone ?? '' })}
            />
            {fieldError('name') && (
              <p className="field-error" role="alert">
                {fieldError('name')}
              </p>
            )}
          </div>
          <div className="form-field">
            <label htmlFor="project-seller-phone">{t('Seller (purchase) phone')}</label>
            <input
              id="project-seller-phone"
              type="tel"
              value={value?.phone ?? ''}
              onChange={(event) => set({ name: value?.name ?? '', phone: event.target.value })}
            />
            {fieldError('phone') && (
              <p className="field-error" role="alert">
                {fieldError('phone')}
              </p>
            )}
          </div>
        </div>
      ) : (
        <div className="form-field">
          <label htmlFor="project-seller">{t('Seller (purchase)')}</label>
          <select
            id="project-seller"
            value={value?.id ?? ''}
            onChange={(event) => set(event.target.value ? { id: event.target.value } : null)}
          >
            <option value="">{t('No default seller (purchase)')}</option>
            {value?.id && !sellers.data?.some((seller) => seller.id === value.id) && (
              <option value={value.id}>{t('Current project seller (purchase)')}</option>
            )}
            {sellers.data?.map((seller) => (
              <option key={String(seller.id)} value={String(seller.id)}>
                {String(seller.name)} — {String(seller.phone)} (
                {String((seller.project as Row)?.name ?? '')})
              </option>
            ))}
          </select>
          {sellers.isLoading && <small>{t('Loading seller (purchase) contacts...')}</small>}
          {sellers.isError && (
            <>
              <ErrorState error={sellers.error} />
              <Button type="button" variant="ghost" onClick={() => void sellers.refetch()}>
                {t('Retry')}
              </Button>
            </>
          )}
        </div>
      )}
    </fieldset>
  );
}
