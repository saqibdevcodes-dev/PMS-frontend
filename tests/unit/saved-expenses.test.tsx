import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import PropertyExpensesPage from '../../src/features/expenses/PropertyExpensesPage';
import { useAuth } from '../../src/stores/auth';
import { usePreferences } from '../../src/stores/preferences';
import type { User } from '../../src/lib/types';

const project = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
const second = 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
const unit = 'cccccccc-cccc-4ccc-cccc-cccccccccccc';
const cash = 'dddddddd-dddd-4ddd-dddd-dddddddddddd';
const list = (items: unknown[]) => ({
  items,
  pagination: { page: 1, limit: 25, total: items.length, totalPages: 1 },
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  useAuth.getState().clear();
});

function setup(canPost = true) {
  usePreferences.getState().setProject(project, 'First project');
  useAuth.getState().setUser({
    permissions: [
      'finance.read',
      'projects.read',
      'inventory.read',
      ...(canPost ? ['finance.post'] : []),
    ],
  } as User);
  const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
    const path = new URL(url, 'http://localhost').pathname;
    const data = path.endsWith('/expense-settings')
      ? {
          categories: [{ name: 'Food & Refreshments', appliesTo: 'BOTH', accountId: null }],
          recordedCategories: [],
          cash: { id: cash, name: 'Cash' },
          banks: [],
        }
      : path.endsWith('/accounts')
        ? []
        : path.endsWith('/units')
          ? list(path.includes(project) ? [{ id: unit, number: 'A-101' }] : [])
          : path.endsWith('/projects')
            ? list([
                { id: project, name: 'First project', timezone: 'Asia/Karachi' },
                { id: second, name: 'Second project', timezone: 'Asia/Karachi' },
              ])
            : path.endsWith('/expense-history')
              ? list([
                  {
                    id: 'history',
                    reference: 'PUR-101',
                    amount: '50',
                    status: 'POSTED',
                    unit: { number: 'A-101' },
                    items: [{ name: 'Saved paint', amount: '50' }],
                  },
                ])
              : init?.method === 'POST'
                ? { id: 'posted' }
                : {
                    ...list([]),
                    summary: { total: '0.00', property: '0.00', general: '0.00', today: '0.00' },
                  };
    return new Response(JSON.stringify({ success: true, data }));
  });
  vi.stubGlobal('fetch', fetcher);
  render(
    <MemoryRouter>
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <PropertyExpensesPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
  return fetcher;
}

async function select(trigger: HTMLElement, label: string) {
  fireEvent.click(trigger);
  fireEvent.click(await screen.findByRole('option', { name: label }));
}

it('posts Rs. 200 cash for refreshments without a property or supplier', async () => {
  const fetcher = setup();
  fireEvent.click(await screen.findByRole('button', { name: 'Add expense' }));
  const sheet = within(await screen.findByRole('dialog', { name: 'Add expense' }));
  expect(sheet.queryByRole('combobox', { name: 'Property' })).toBeNull();
  await select(sheet.getByRole('combobox', { name: 'Category' }), 'Food & Refreshments');
  fireEvent.change(sheet.getByLabelText(/^Amount/), { target: { value: '200' } });
  fireEvent.change(sheet.getByLabelText('Description'), { target: { value: 'Staff tea' } });
  const submit = sheet.getByRole('button', { name: 'Post expense' }) as HTMLButtonElement;
  await waitFor(() => expect(submit.disabled).toBe(false));
  fireEvent.click(submit);
  await waitFor(() => {
    const call = fetcher.mock.calls.find(([, options]) => options?.method === 'POST');
    expect(call?.[0]).toContain('/projects/' + project + '/expenses');
    expect(new Headers(call?.[1]?.headers).has('Idempotency-Key')).toBe(true);
    expect(JSON.parse(String(call?.[1]?.body))).toMatchObject({
      expenseType: 'GENERAL',
      unitId: null,
      vendorId: null,
      amount: '200.00',
      paymentAccountId: cash,
    });
  });
});

it('clears the selected property when the project changes', async () => {
  setup();
  fireEvent.click(await screen.findByRole('button', { name: 'Add expense' }));
  const sheet = within(await screen.findByRole('dialog', { name: 'Add expense' }));
  await select(sheet.getByRole('combobox', { name: 'Expense type' }), 'Property expense');
  await select(sheet.getByRole('combobox', { name: 'Property' }), 'A-101');
  await select(sheet.getByRole('combobox', { name: 'Project' }), 'Second project');
  await waitFor(() =>
    expect(sheet.getByRole('combobox', { name: 'Property' }).textContent).toContain(
      'Choose a property',
    ),
  );
  expect((sheet.getByRole('button', { name: 'Post expense' }) as HTMLButtonElement).disabled).toBe(
    true,
  );
});

it('keeps historical purchase expenses read-only for a finance viewer', async () => {
  const fetcher = setup(false);
  expect(screen.queryByRole('button', { name: 'Add expense' })).toBeNull();
  await select(
    screen.getByRole('combobox', { name: 'Expense view' }),
    'Historical purchase expenses',
  );
  fireEvent.click(await screen.findByRole('button', { name: 'View' }));
  const sheet = within(await screen.findByRole('dialog', { name: 'PUR-101' }));
  expect(sheet.getByText('Saved paint')).toBeDefined();
  expect(sheet.queryByRole('button', { name: /Save|Reverse|Post/ })).toBeNull();
  expect(fetcher.mock.calls.every(([, init]) => !init?.method || init.method === 'GET')).toBe(true);
});
