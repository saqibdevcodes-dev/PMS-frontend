import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import PropertyExpensesPage from '../../src/features/expenses/PropertyExpensesPage';
import { useAuth } from '../../src/stores/auth';
import { usePreferences } from '../../src/stores/preferences';
import type { User } from '../../src/lib/types';
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  useAuth.getState().clear();
});
it.each(['sold', 'read-only user'])('does not allow additions for a %s', async (condition) => {
  usePreferences.getState().setProject('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa', 'Project');
  useAuth.getState().setUser({
    permissions: condition === 'sold' ? ['finance.read', 'finance.post'] : ['finance.read'],
  } as User);
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            success: true,
            data: {
              items: [
                {
                  id: 'purchase',
                  title: 'Property',
                  status: 'POSTED',
                  unit: { status: condition === 'sold' ? 'SOLD' : 'AVAILABLE' },
                  expenseItems: [],
                },
              ],
              pagination: { totalPages: 1 },
            },
          }),
        ),
    ),
  );
  render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient()}>
        <PropertyExpensesPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
  fireEvent.click(await screen.findByRole('button', { name: 'View finalized expenses' }));
  expect(screen.queryByRole('button', { name: 'Add expense line' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Save expenses' })).toBeNull();
});
it.each(['DRAFT', 'POSTED'])(
  'allows new expenses on %s properties while keeping saved rows locked',
  async (status) => {
    usePreferences.getState().setProject('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa', 'Project');
    useAuth.getState().setUser({ permissions: ['finance.read', 'finance.post'] } as User);
    const fetcher = vi.fn(
      async (_url: string, _init?: RequestInit) =>
        new Response(
          JSON.stringify({
            success: true,
            data: {
              items: [
                {
                  id: 'purchase',
                  title: 'Property',
                  status,
                  unit: { status: 'AVAILABLE' },
                  updatedAt: '2026-12-05T10:00:00.000Z',
                  expenseItems: [
                    { id: 'old', name: 'Saved paint', category: 'Works', amount: '50' },
                  ],
                },
              ],
              pagination: { totalPages: 1 },
            },
          }),
        ),
    );
    vi.stubGlobal('fetch', fetcher);
    render(
      <MemoryRouter>
        <QueryClientProvider client={new QueryClient()}>
          <PropertyExpensesPage />
        </QueryClientProvider>
      </MemoryRouter>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Add expenses' }));
    expect((screen.getByDisplayValue('Saved paint') as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByDisplayValue('Works') as HTMLInputElement).disabled).toBe(true);
    expect(screen.queryByRole('button', { name: 'Remove expense 1' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Add expense line' }));
    expect((screen.getAllByLabelText('Expense description')[1] as HTMLInputElement).disabled).toBe(
      false,
    );
    expect(screen.getByRole('button', { name: 'Remove expense 2' })).toBeDefined();
    fireEvent.change(screen.getAllByLabelText('Expense description')[1]!, {
      target: { value: 'Additional repairs' },
    });
    fireEvent.change(
      document.querySelectorAll('.property-expense-line input[inputmode="decimal"]')[1]!,
      { target: { value: '25' } },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save expenses' }));
    await waitFor(() => {
      const saved = fetcher.mock.calls.find(([, init]) => init?.method === 'PATCH');
      expect(saved).toBeDefined();
      expect(JSON.parse(String(saved?.[1]?.body))).toMatchObject({
        expenseItems: [
          { id: 'old', name: 'Saved paint', category: 'Works', amount: '50.00' },
          { name: 'Additional repairs', category: 'Renovation & Building', amount: '25.00' },
        ],
        expectedUpdatedAt: '2026-12-05T10:00:00.000Z',
      });
    });
  },
);
