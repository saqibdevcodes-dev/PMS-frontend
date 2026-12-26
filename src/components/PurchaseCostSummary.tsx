import { Money } from './Money';
import Decimal from 'decimal.js';
import { useFormContext, useWatch } from 'react-hook-form';
import { t } from '../lib/i18n';

export function PurchaseCostSummary() {
  const { control } = useFormContext();
  const values = useWatch({
    control,
    name: ['price', 'taxes', 'legalFees', 'brokerage', 'otherCosts'],
  });
  const amounts = values.map((value) => {
    try {
      return new Decimal(String(value || 0));
    } catch {
      return new Decimal(0);
    }
  });
  const extras = amounts.slice(1).reduce((total, value) => total.plus(value), new Decimal(0));
  return (
    <section className="purchase-cost-summary form-full" aria-label={t('Purchase cost summary')}>
      <div>
        <span>{t('Purchase price')}</span>
        <strong>
          <Money value={amounts[0]} />
        </strong>
      </div>
      <div>
        <span>{t('Additional purchase costs')}</span>
        <strong>
          <Money value={extras} />
        </strong>
      </div>
      <div>
        <span>{t('Total purchase cost')}</span>
        <strong>
          <Money value={extras.plus(amounts[0]!)} />
        </strong>
      </div>
    </section>
  );
}
