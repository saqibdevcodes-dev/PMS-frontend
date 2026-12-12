import { describe, expect, it } from 'vitest';
import { operations } from '../../src/lib/contract';
import {
  reportDefinitions,
  reportValues,
  requestFilters,
  selectedReport,
  switchReport,
} from '../../src/features/reports/report-config';

const timezone = 'Asia/Karachi';
const now = new Date('2026-12-31T20:30:00Z');
const reports = reportDefinitions(true);
const definition = (kind: string) => selectedReport(reports, kind);

describe('report configuration', () => {
  it('exposes every contract report exactly once and filters finance access', () => {
    const reportOperation = operations.find(
      ({ path, method }) => path === '/projects/{projectId}/reports' && method === 'get',
    );
    const kinds = reportOperation?.parameters.find(({ name }) => name === 'kind')?.schema.enum;
    expect(reports.map(({ kind }) => kind).sort()).toEqual([...kinds!].sort());
    const operational = reportDefinitions(false);
    expect(selectedReport(operational, 'balance-sheet').kind).toBe('sales-payment-report');
    expect(operational.some(({ kind }) => kind === 'vendor-ledger')).toBe(false);
  });

  it('uses the project month and as-of date across a timezone day boundary', () => {
    expect(
      reportValues(definition('sales-payment-report'), new URLSearchParams(), timezone, now),
    ).toMatchObject({ from: '2027-01-01', to: '2027-01-31' });
    expect(
      requestFilters(
        reportValues(definition('balance-sheet'), new URLSearchParams(), timezone, now),
      ),
    ).toEqual({ kind: 'balance-sheet', to: '2027-01-01' });
  });

  it('honours explicit open-ended and cleared dates and removes unrelated filters on switch', () => {
    const sales = definition('sales-payment-report');
    const first = reportValues(
      sales,
      new URLSearchParams('from=2026-11-08&phase=A'),
      timezone,
      now,
    );
    expect(requestFilters(first)).toEqual({ kind: sales.kind, from: '2026-11-08', phase: 'A' });
    expect(requestFilters(switchReport(sales, definition('inventory'), first, timezone))).toEqual({
      kind: 'inventory',
      phase: 'A',
    });
    const cleared = reportValues(sales, new URLSearchParams('from=&to='), timezone, now);
    expect(requestFilters(cleared)).toEqual({ kind: sales.kind });
    expect(
      reportValues(definition('vendor-ledger'), new URLSearchParams(), timezone, now),
    ).toMatchObject({ vendorId: '' });
  });
});
