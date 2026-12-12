import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import TransferForm from '../../src/features/forms/TransferForm';
import { usePreferences } from '../../src/stores/preferences';
import { useAuth } from '../../src/stores/auth';
import type { User } from '../../src/lib/types';
const printSection = vi.hoisted(() => vi.fn(async () => {}));
vi.mock('../../src/platform/adapter', async (original) => ({
  ...(await original<object>()),
  printSection,
}));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  useAuth.getState().clear();
});
function setup(permissions = ['transfers.request']) {
  usePreferences
    .getState()
    .setProject('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa', 'Stale project name');
  useAuth.getState().setUser({ permissions } as User);
  const fetcher = vi.fn(
    async (_url: string, _init?: RequestInit) =>
      new Response(JSON.stringify({ success: true, data: { name: 'Garden Home', logoId: null } })),
  );
  vi.stubGlobal('fetch', fetcher);
  render(
    <MemoryRouter>
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <TransferForm />
      </QueryClientProvider>
    </MemoryRouter>,
  );
  return fetcher;
}
it('opens the supplied layout with project branding and prints entered values without submitting a transfer', async () => {
  const fetcher = setup();
  await waitFor(() =>
    expect((screen.getByLabelText('Project') as HTMLInputElement).value).toBe('Garden Home'),
  );
  expect((screen.getByLabelText('Project') as HTMLInputElement).readOnly).toBe(true);
  for (const [label, value] of [
    ['Transfer form number', 'TR-0042'],
    ['Assigner name', 'Ali Ahmed'],
    ['Assignee name', 'Sara Khan'],
    ['Unit code', 'B-42'],
    ['Remarks line 1', 'Office review pending'],
  ])
    fireEvent.change(screen.getByLabelText(label!), { target: { value } });
  expect(screen.getByText('Ali Ahmed')).toBeDefined();
  expect(screen.getByText('Sara Khan')).toBeDefined();
  expect(
    (screen.getByRole('button', { name: 'Print transfer form' }) as HTMLButtonElement).disabled,
  ).toBe(true);
  fireEvent.load(document.querySelector('.transfer-layout')!);
  fireEvent.click(screen.getByRole('button', { name: 'Print transfer form' }));
  await waitFor(() => expect(printSection).toHaveBeenCalledWith('print-transfer-form-active'));
  expect(
    fetcher.mock.calls.every(
      (call) =>
        call.length < 2 ||
        !(call[1] as RequestInit)?.method ||
        (call[1] as RequestInit).method === 'GET',
    ),
  ).toBe(true);
});
it('does not expose the form to staff without transfer or document permissions', () => {
  const fetcher = setup(['inventory.read']);
  expect(screen.queryByLabelText('Assigner name')).toBeNull();
  expect(fetcher).not.toHaveBeenCalled();
});
