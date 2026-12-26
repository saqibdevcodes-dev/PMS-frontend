import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PropertyPurchaseWizard } from '../../src/features/resources/PropertyPurchaseWizard';
import { usePreferences } from '../../src/stores/preferences';
import { useAuth } from '../../src/stores/auth';
import type { User } from '../../src/lib/types';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  useAuth.getState().clear();
});

it('starts with the project seller, creates only a new property and saves once after three steps', async () => {
  const projectId = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
  const sellerId = 'dddddddd-dddd-4ddd-dddd-dddddddddddd';
  usePreferences.getState().setProject(projectId, 'Test project');
  useAuth
    .getState()
    .setUser({ permissions: ['inventory.read', 'finance.read', 'projects.read'] } as User);
  const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
    const data =
      init?.method === 'POST'
        ? { id: 'new-purchase' }
        : url.endsWith('/projects/' + projectId)
          ? { defaultSellerId: sellerId, location: 'Multan' }
          : url.includes('/plot-capacity')
            ? { configured: false }
            : {
                items: [
                  {
                    id: sellerId,
                    name: 'Project landowner',
                    phone: '03001234567',
                    category: 'SELLER',
                  },
                ],
                pagination: { page: 1, limit: 100, total: 1, totalPages: 1 },
              };
    return new Response(JSON.stringify({ success: true, data }));
  });
  vi.stubGlobal('fetch', fetcher);
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <PropertyPurchaseWizard onClose={() => {}} />
    </QueryClientProvider>,
  );
  const seller = await screen.findByRole('combobox', { name: 'Seller (purchase)' });
  await waitFor(() => expect((seller as HTMLSelectElement).value).toBe(sellerId));
  const propertyNumber = screen.getByLabelText(/Property number/);
  expect(
    seller.compareDocumentPosition(propertyNumber) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(screen.queryByText('Select from Project Inventory')).toBeNull();
  expect(screen.queryByRole('combobox', { name: 'Choose Property from Inventory' })).toBeNull();
  expect(screen.getByRole('list', { name: 'Property purchase steps' }).children).toHaveLength(3);
  for (const label of ['Property area', 'Phase', 'Block', 'Sector', 'Tower', 'Floor'])
    expect(screen.getByLabelText(new RegExp(label))).toBeDefined();
  fireEvent.click(screen.getByRole('combobox', { name: /Property type/ }));
  fireEvent.click(screen.getByRole('option', { name: 'Residential plot' }));
  expect(screen.getByRole('combobox', { name: 'Area unit' }).textContent).toContain('Marla');
  expect(screen.queryByLabelText('Property price')).toBeNull();
  fireEvent.change(propertyNumber, { target: { value: 'LC-42' } });
  fireEvent.change(screen.getByLabelText(/Property area/), { target: { value: '4.6775' } });
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  fireEvent.change(await screen.findByLabelText('Agreement / File Reference'), {
    target: { value: 'AGR-42' },
  });
  fireEvent.change(screen.getByLabelText(/Total purchase price/i), { target: { value: '467750' } });
  fireEvent.click(screen.getByRole('button', { name: 'Back' }));
  expect((screen.getByLabelText(/Property area/) as HTMLInputElement).value).toBe('4.6775');
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  await screen.findByLabelText('Agreement / File Reference');
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  expect(await screen.findByText('4.6775 marla')).toBeDefined();
  expect(fetcher.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(0);
  fireEvent.click(screen.getByRole('button', { name: 'Save and submit' }));
  await waitFor(() => {
    const saved = fetcher.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(JSON.parse(String(saved?.[1]?.body))).toMatchObject({
      vendorId: sellerId,
      unitId: null,
      price: '467750.00',
      unit: { number: 'LC-42', size: '4.6775', measurementUnit: 'marla', price: '467750.00' },
    });
  });
});

it('loads saved draft expenses from the server before opening the edit form', async () => {
  const projectId = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
  const purchaseId = 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
  usePreferences.getState().setProject(projectId, 'Test project');
  const purchase = {
    id: purchaseId,
    unitId: 'cccccccc-cccc-4ccc-cccc-cccccccccccc',
    vendorId: 'dddddddd-dddd-4ddd-dddd-dddddddddddd',
    title: 'Plot A-1',
    location: 'Block A',
    fileReference: 'AGR-A-1',
    purchaseDate: '2026-11-20T00:00:00.000Z',
    price: '1000',
    taxes: '10',
    legalFees: '0',
    brokerage: '0',
    otherCosts: '1250',
    expenseItems: [
      { id: 'roof-1', name: 'Roof repairs', category: 'Renovation & Building', amount: '1250' },
    ],
    status: 'DRAFT',
    notes: 'Saved draft',
  };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(['purchase-edit-record', projectId, purchaseId], {
    ...purchase,
    expenseItems: [],
  });
  const fetcher = vi.fn(async (url: string) => {
    const data = url.endsWith(`/property-purchases/${purchaseId}`)
      ? purchase
      : { items: [], pagination: { page: 1, limit: 100, total: 0, totalPages: 1 } };
    return new Response(JSON.stringify({ success: true, data }));
  });
  vi.stubGlobal('fetch', fetcher);
  render(
    <QueryClientProvider client={client}>
      <PropertyPurchaseWizard record={{ id: purchaseId }} onClose={() => {}} />
    </QueryClientProvider>,
  );
  await waitFor(() =>
    expect(fetcher).toHaveBeenCalledWith(
      expect.stringContaining(`/property-purchases/${purchaseId}`),
      expect.any(Object),
    ),
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Next' }));
  expect(screen.queryByRole('button', { name: /Add expense/ })).toBeNull();
  expect(screen.queryByLabelText('Amount')).toBeNull();
  expect(screen.getByDisplayValue('Saved draft')).toBeDefined();
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  expect(await screen.findByText(/Historical direct costs/)).toBeDefined();
});

it('shows posted purchases as read-only if opened directly', async () => {
  const projectId = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
  const purchaseId = 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
  const unitId = 'cccccccc-cccc-4ccc-cccc-cccccccccccc';
  const vendorId = 'dddddddd-dddd-4ddd-dddd-dddddddddddd';
  usePreferences.getState().setProject(projectId, 'Test project');
  useAuth.getState().setUser({ permissions: ['inventory.read'] } as User);
  const purchase = {
    id: purchaseId,
    status: 'POSTED',
    updatedAt: '2026-11-21T12:00:00.000Z',
    unitId,
    vendorId,
    title: 'Plot A-1',
    location: 'Block A',
    fileReference: 'AGR-A-1',
    purchaseDate: '2026-11-20T00:00:00.000Z',
    price: '1000',
    taxes: '10',
    legalFees: '0',
    brokerage: '0',
    otherCosts: '1250',
    expenseItems: [
      { id: 'roof-1', name: 'Roof repairs', category: 'Renovation & Building', amount: '1250' },
    ],
    notes: 'Posted purchase',
  };
  const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
    const data =
      init?.method === 'PATCH'
        ? purchase
        : url.endsWith(`/property-purchases/${purchaseId}`)
          ? purchase
          : { items: [], pagination: { page: 1, limit: 100, total: 0, totalPages: 1 } };
    return new Response(JSON.stringify({ success: true, data }));
  });
  vi.stubGlobal('fetch', fetcher);
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <PropertyPurchaseWizard record={{ id: purchaseId }} onClose={() => {}} />
    </QueryClientProvider>,
  );
  expect(
    await screen.findByText('This purchase is read-only. Use Expenses to record new costs.'),
  ).toBeDefined();
  expect(screen.queryByRole('button', { name: /Save/ })).toBeNull();
});
