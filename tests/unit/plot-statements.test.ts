import { describe, it, expect } from 'vitest';
import { areaInMarla, statementRows } from '../../src/features/reports/PlotStatement';
import { landPreview } from '../../src/lib/land-area';

describe('property statements', () => {
  it('matches the sample contract, rate, receipt and running balance', () => {
    const { rows, totals } = statementRows(
      {
        project: { timezone: 'Asia/Karachi' },
        bookings: [
          {
            id: 'booking',
            reference: 'B1',
            unit: {
              number: '243',
              type: 'RESIDENTIAL_PLOT',
              size: '5.5',
              measurementUnit: 'marla',
            },
            total: '3932500',
            downPayment: '983125',
            createdAt: '2026-11-14T06:00:00Z',
            payments: [
              {
                amount: '1583634',
                paidAt: '2026-11-14T06:00:00Z',
                method: 'CASH',
                receipt: { reference: '193' },
              },
            ],
          },
        ],
      },
      true,
      '',
    );
    expect(rows[0]).toMatchObject({ rate: '715000.00', balance: '3932500.00', down: '983125' });
    expect(rows[1]).toMatchObject({ reference: '193', balance: '2348866.00' });
    expect(totals.cr.toString()).toBe('1583634');
  });
  it('keeps supplier payments on the debit side and omits reversed vouchers', () => {
    const { rows } = statementRows(
      {
        purchases: [{ reference: 'P1', purchaseAmount: '500', purchaseDate: '2026-02-01' }],
        payments: [
          { amount: '300', status: 'REVERSED' },
          { amount: '200', status: 'POSTED', paidAt: '2026-03-01' },
        ],
      },
      false,
      '',
    );
    expect(rows).toHaveLength(2);
    expect(rows[1]).toMatchObject({ dr: '200', balance: '300.00' });
  });
  it('converts both preset and custom areas without assuming a missing standard', () => {
    for (const standard of ['270', '270.125']) {
      expect(areaInMarla({ size: standard, measurementUnit: 'sq ft' }, standard)?.toString()).toBe(
        '1',
      );
      expect(
        landPreview({
          purchasedArea: '10',
          plotAreaUnit: 'marla',
          marlaSquareFeet: standard,
          nonPlotAreas: [{ area: '270', unit: 'sq ft' }],
        }).error,
      ).toBeUndefined();
    }
    expect(areaInMarla({ size: '1234', measurementUnit: 'sq ft' }, null)).toBeUndefined();
  });
});
