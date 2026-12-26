import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createRequire } from 'node:module';
import { bookingIdentity, labelOf, money, purchaseIdentity } from '../../src/lib/format';
import { formatRelationOption } from '../../src/components/RelationSelect';
import { parseCsv } from '../../src/lib/csv';
import { normalize, validator } from '../../src/lib/schema';
import { operation } from '../../src/lib/contract';
import { navigationPages } from '../../src/lib/navigation';
import { allowedAction, resources } from '../../src/features/resources/catalog';
import { useAuth } from '../../src/stores/auth';
import { formatPhone, isValidPhone } from '../../src/lib/phone';
import type { User } from '../../src/lib/types';
const require = createRequire(import.meta.url);
const {
  serverUrl,
  desktopServerUrl,
  externalUrl,
  assetPath,
} = require('../../electron/security.cjs');
beforeEach(() => {
  useAuth.getState().clear();
  vi.restoreAllMocks();
});
describe('exact values and contract-driven validation', () => {
  it('keeps the booking reference after the management columns', () => {
    const bookingColumns = resources.find((resource) => resource.slug === 'bookings')!.columns;
    expect(bookingColumns[0]).toBe('unit');
    expect(bookingColumns.at(-1)).toBe('reference');
  });
  it('accepts a broker name and exact brokerage fee on booking creation', () => {
    const schema = operation('post', '/projects/{projectId}/bookings').body!;
    const body = {
      customerId: 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',
      unitId: 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',
      paymentType: 'FULL_PAYMENT',
      brokerName: 'Sale broker',
      brokerageFee: '125.50',
      sellingExpenseItems: [{ name: 'Advertising', amount: '24.75' }],
    };
    expect(validator(schema).safeParse(body).success).toBe(true);
    expect(validator(schema).safeParse({ ...body, brokerageFee: '125.501' }).success).toBe(false);
    expect(
      validator(schema).safeParse({
        ...body,
        sellingExpenseItems: [{ name: 'Advertising', amount: '0.001' }],
      }).success,
    ).toBe(false);
  });
  it('keeps the purchase reference after property and seller details', () => {
    const columns = resources.find((resource) => resource.slug === 'property-purchases')!.columns;
    expect(columns[0]).toBe('title');
    expect(columns.indexOf('vendor')).toBeLessThan(columns.indexOf('reference'));
    expect(columns.at(-1)).toBe('reference');
  });
  it('uses the Add property fields for a new lifecycle purchase', () => {
    const property = operation('post', '/projects/{projectId}/units').body;
    const purchase = operation('post', '/projects/{projectId}/property-purchases').body;
    expect(purchase?.properties?.unit?.properties).toEqual(property?.properties);
    expect(purchase?.properties?.unit?.required).toEqual(property?.required);
  });
  it('identifies a property purchase by property and seller', () => {
    const purchase = {
      reference: 'PUR-00000003',
      title: 'Commercial plot 117-B',
      vendor: { name: 'Land seller' },
    };
    expect(purchaseIdentity(purchase)).toEqual({
      title: 'Commercial plot 117-B — Seller (purchase): Land seller',
      reference: 'PUR-00000003',
    });
    expect(labelOf(purchase)).toBe('Commercial plot 117-B — Seller (purchase): Land seller');
  });
  it('identifies bookings by property and customer while retaining the reference', () => {
    const booking = {
      reference: 'BKG-00000001',
      unit: { number: 'Land-78' },
      customer: { name: 'Hamza Shahzad' },
    };
    expect(bookingIdentity(booking)).toEqual({
      title: 'Land-78 — Hamza Shahzad',
      reference: 'BKG-00000001',
    });
    expect(labelOf(booking)).toBe('Land-78 — Hamza Shahzad');
    expect(formatRelationOption(booking, 'bookingId')).toMatchObject({
      label: 'Property Land-78 — Hamza Shahzad',
    });
    expect(bookingIdentity({ reference: 'RCT-00000001' })).toBeNull();
  });
  it('formats decimal strings without losing cents or large integer precision', () => {
    expect(money('9007199254740993.25', 'PKR')).toBe('PKR 9,007,199,254,740,993.25');
    expect(money('0.10', 'USD')).toBe('USD 0.10');
    expect(money('bad')).toBe('—');
  });
  it('validates a real payment request without converting monetary values to numbers', () => {
    const schema = operation('post', '/projects/{projectId}/payments').body!;
    const body = {
      bookingId: 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',
      amount: '12.34',
      method: 'CASH',
      paidAt: '2026-09-23T10:00:00Z',
      receivingAccountId: 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',
    };
    expect(validator(schema).safeParse(normalize(schema, body)).success).toBe(true);
    expect(validator(schema).safeParse({ ...body, amount: 12.34 }).success).toBe(false);
    expect(validator(schema).safeParse({ ...body, amount: '12.345' }).success).toBe(false);
    expect(validator(schema).safeParse({ ...body, method: 'UNSUPPORTED' }).success).toBe(false);
  });
  it('drops empty optional fields but preserves false and decimal zero', () => {
    const schema = {
      type: 'object',
      properties: {
        amount: { type: 'string' },
        notes: { type: 'string' },
        active: { type: 'boolean' },
      },
      required: ['amount'],
    };
    expect(normalize(schema, { amount: '0.00', notes: '', active: false })).toEqual({
      amount: '0.00',
      active: false,
    });
  });
  it('preserves explicit empty galleries on edits and leaves omitted galleries unchanged', () => {
    const schema = operation('patch', '/projects/{projectId}/units/{id}').body!;
    expect(normalize(schema, { photoIds: [] })).toEqual({ photoIds: [] });
    expect(normalize(schema, { number: 'A-104' })).toEqual({ number: 'A-104' });
    expect(
      validator(schema).safeParse({
        photoIds: Array.from(
          { length: 20 },
          (_, index) => `aaaaaaaa-aaaa-4aaa-aaaa-${index.toString(16).padStart(12, '0')}`,
        ),
      }).success,
    ).toBe(true);
    expect(
      validator(schema).safeParse({
        photoIds: Array.from(
          { length: 21 },
          (_, index) => `aaaaaaaa-aaaa-4aaa-aaaa-${index.toString(16).padStart(12, '0')}`,
        ),
      }).success,
    ).toBe(false);
    expect(schema.properties).not.toHaveProperty('price');
    expect(schema.properties).not.toHaveProperty('charges');
  });
});
describe('customer phone fields', () => {
  it('uses the registration format in quick-add forms', () => {
    expect(formatPhone('03001234567')).toBe('0300-1234567');
    expect(formatPhone('+923001234567')).toBe('+92-300-1234567');
    expect(isValidPhone('0300-1234567')).toBe(true);
    expect(isValidPhone('0300-123')).toBe(false);
  });
});
describe('expense navigation', () => {
  it('exposes the dedicated expenses page in primary navigation', () => {
    expect(navigationPages.some((item) => item.to === '/expenses')).toBe(true);
  });
});
describe('CSV inventory imports', () => {
  it('supports quoted separators, escaped quotes, CRLF, and exact amounts', () => {
    expect(
      parseCsv('number,price,phase\r\n"A,""1""",9007199254740993.25,"North\nSide"\r\n'),
    ).toEqual([{ number: 'A,"1"', price: '9007199254740993.25', phase: 'North\nSide' }]);
  });
  it('rejects ambiguous rows and duplicate headers', () => {
    expect(() => parseCsv('number,number\na,b')).toThrow('unique');
    expect(() => parseCsv('number,price\na')).toThrow('fields');
    expect(() => parseCsv('number\n"unfinished')).toThrow('Unclosed');
  });
});
describe('workflow permissions', () => {
  const user = {
    id: 'maker',
    name: 'Maker',
    email: 'maker@test.invalid',
    permissions: ['bookings.approve', 'payments.verify'],
    projects: [],
  } as User;
  it('allows direct confirmation only for permitted employees and draft bookings', () => {
    const op = operation('post', '/projects/{projectId}/bookings/{id}/confirm');
    useAuth.getState().setUser(user);
    expect(allowedAction(op, { status: 'DRAFT' })).toBe(true);
    expect(allowedAction(op, { status: 'CONFIRMED' })).toBe(false);
    useAuth.getState().setUser({ ...user, permissions: ['bookings.create'] });
    expect(allowedAction(op, { status: 'DRAFT' })).toBe(false);
  });
  it('still prevents the payment receiver from verifying their own payment', () => {
    const op = operation('post', '/projects/{projectId}/payments/{id}/verify');
    useAuth.getState().setUser(user);
    expect(allowedAction(op, { status: 'PENDING', receivedBy: user.id })).toBe(false);
    expect(allowedAction(op, { status: 'PENDING', receivedBy: 'other' })).toBe(true);
  });
});

describe('desktop security boundaries', () => {
  it('uses the production API in installed builds even with inherited local settings', () => {
    const production = 'https://api.etihadrealestate.tech/api/v1';
    expect(desktopServerUrl({ packaged: true })).toBe(production);
    expect(
      desktopServerUrl({
        packaged: true,
        environmentUrl: 'http://127.0.0.1:4100/api/v1',
        configuredUrl: 'http://localhost:4000/api/v1',
      }),
    ).toBe(production);
  });
  it('keeps local defaults and explicit server overrides available for source development', () => {
    expect(desktopServerUrl({ packaged: false })).toBe('http://127.0.0.1:4000/api/v1');
    expect(
      desktopServerUrl({ packaged: false, configuredUrl: 'http://localhost:4100/api/v1' }),
    ).toBe('http://localhost:4100/api/v1');
    expect(
      desktopServerUrl({
        packaged: false,
        environmentUrl: 'http://localhost:4200/api/v1',
        configuredUrl: 'http://localhost:4100/api/v1',
      }),
    ).toBe('http://localhost:4200/api/v1');
  });
  it('accepts localhost development and HTTPS production API URLs only', () => {
    expect(serverUrl('http://127.0.0.1:4000/api/v1')).toContain('4000');
    expect(serverUrl('https://pms.example/api/v1/')).toBe('https://pms.example/api/v1');
    for (const url of [
      'http://pms.example/api/v1',
      'https://user:secret@pms.example/api/v1',
      'file:///api/v1',
      'https://pms.example/other',
    ])
      expect(() => serverUrl(url)).toThrow();
  });
  it('rejects unsafe navigation and asset traversal', () => {
    for (const url of ['javascript:alert(1)', 'file:///C:/Windows', 'http://public.example/'])
      expect(() => externalUrl(url)).toThrow();
    expect(() => assetPath('C:\\app\\dist', '/..%2Fsecret')).toThrow();
    expect(() => assetPath('C:\\app\\dist', '/..\\secret')).toThrow();
  });
  it('enables card and tabular views for customers with default card view configuration', () => {
    const customerResource = resources.find((r) => r.slug === 'customers');
    expect(customerResource).toBeDefined();
    expect(customerResource?.views).toBe(true);
  });
});
