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

it('starts with the project seller, creates only a new property and saves through two steps', async () => {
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
  const seller = await screen.findByRole('combobox', { name: 'Seller / Landowner' });
  await waitFor(() => expect((seller as HTMLSelectElement).value).toBe(sellerId));
  const propertyNumber = screen.getByLabelText(/Property number/);
  expect(
    seller.compareDocumentPosition(propertyNumber) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(screen.queryByText('Select from Project Inventory')).toBeNull();
  expect(screen.queryByRole('combobox', { name: 'Choose Property from Inventory' })).toBeNull();
  expect(document.querySelectorAll('.pw-step-item').length).toBe(2);
  for (const label of [
    'Property area',
    'Property price',
    'Phase',
    'Block',
    'Sector',
    'Tower',
    'Floor',
  ])
    expect(screen.getByLabelText(new RegExp(label))).toBeDefined();
  fireEvent.click(screen.getByRole('combobox', { name: /Property type/ }));
  fireEvent.click(screen.getByRole('option', { name: 'Residential plot' }));
  fireEvent.click(screen.getByRole('combobox', { name: 'Area unit' }));
  fireEvent.click(screen.getByRole('option', { name: 'Marla' }));
  for (const [label, value] of [
    ['Property number', 'LC-42'],
    ['Property area', '5'],
    ['Property price', '650000'],
  ])
    fireEvent.change(screen.getByLabelText(new RegExp(label!)), { target: { value } });
  fireEvent.click(screen.getByRole('button', { name: 'Confirm property details' }));
  await waitFor(() =>
    expect((screen.getByLabelText('Property Title / Description') as HTMLInputElement).value).toBe(
      'LC-42',
    ),
  );
  fireEvent.change(screen.getByLabelText('Agreement / File Reference'), {
    target: { value: 'AGR-42' },
  });
  fireEvent.change(screen.getByLabelText(/Agreed Purchase Price/), { target: { value: '500000' } });
  const next = screen.getByRole('button', { name: 'Continue to Next Step' });
  await waitFor(() => expect((next as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(screen.getByRole('button', { name: '+ Add New Seller' }));
  expect((next as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getAllByRole('button', { name: 'Cancel' })[0]!);
  await waitFor(() => expect((next as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(next);
  expect(screen.getByRole('button', { name: 'Save Draft Acquisition' })).toBeDefined();
  fireEvent.click(screen.getByRole('button', { name: 'Back' }));
  expect((screen.getByLabelText(/Property number/) as HTMLInputElement).value).toBe('LC-42');
  fireEvent.change(screen.getByLabelText(/Property area/), { target: { value: '6' } });
  await waitFor(() =>
    expect(
      (screen.getByRole('button', { name: 'Continue to Next Step' }) as HTMLButtonElement).disabled,
    ).toBe(true),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Confirm property details' }));
  await waitFor(() =>
    expect(
      (screen.getByRole('button', { name: 'Continue to Next Step' }) as HTMLButtonElement).disabled,
    ).toBe(false),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Continue to Next Step' }));
  fireEvent.click(screen.getByRole('button', { name: 'Save Draft Acquisition' }));
  await waitFor(() => {
    const saved = fetcher.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(JSON.parse(String(saved?.[1]?.body))).toMatchObject({
      vendorId: sellerId,
      unitId: null,
      unit: { number: 'LC-42', size: '6' },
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
  const expensesStep = await screen.findByRole('button', { name: /2\. Expenses & finish/ });
  fireEvent.click(expensesStep);
  expect(screen.getByDisplayValue('Roof repairs')).toBeDefined();
  expect((screen.getByDisplayValue('Roof repairs') as HTMLInputElement).disabled).toBe(true);
  expect((screen.getByLabelText('Amount') as HTMLInputElement).disabled).toBe(true);
  expect(screen.getByDisplayValue('Saved draft')).toBeDefined();
});

it('edits posted expenses in the two-step form without changing locked purchase details', async () => {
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
  const expenseStep = await screen.findByRole('button', { name: /2\. Expenses & finish/ });
  expect((screen.getByLabelText(/Agreed Purchase Price/) as HTMLInputElement).disabled).toBe(true);
  fireEvent.click(expenseStep);
  expect(screen.getByDisplayValue('Roof repairs')).toBeDefined();
  fireEvent.click(screen.getByRole('button', { name: 'Save expenses' }));
  await waitFor(() => {
    const call = fetcher.mock.calls.find(
      ([url, init]) =>
        url.endsWith(`/property-purchases/${purchaseId}/expenses`) && init?.method === 'PATCH',
    );
    expect(call).toBeDefined();
    const payload = JSON.parse(String(call?.[1]?.body));
    expect(payload.expenseItems).toEqual([
      { id: 'roof-1', name: 'Roof repairs', category: 'Renovation & Building', amount: '1250.00' },
    ]);
    expect(payload.expectedUpdatedAt).toBe(purchase.updatedAt);
  });
});
