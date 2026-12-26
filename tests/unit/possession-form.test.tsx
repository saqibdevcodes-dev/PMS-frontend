import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import PossessionForm from '../../src/features/forms/PossessionForm';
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
function setup(permissions = ['bookings.read']) {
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
        <PossessionForm />
      </QueryClientProvider>
    </MemoryRouter>,
  );
  return fetcher;
}

it('prints project-branded entries and excludes attorney details unless selected', async () => {
  const fetcher = setup();
  await screen.findByText('Garden Home', { selector: 'p' });
  expect(screen.getByLabelText('Attorney name').closest('[hidden]')).not.toBeNull();
  fireEvent.change(screen.getByLabelText('Attorney involved'), { target: { value: 'YES' } });
  expect(screen.getByLabelText('Attorney name').closest('[hidden]')).toBeNull();
  fireEvent.change(screen.getByLabelText('Attorney name'), { target: { value: 'Ali Khan' } });
  fireEvent.change(screen.getByLabelText('Member name'), { target: { value: 'Sara Ahmed' } });
  fireEvent.change(screen.getByLabelText('Plot number'), { target: { value: 'U-355' } });
  expect(screen.getByText('Sara Ahmed')).toBeDefined();
  fireEvent.change(screen.getByLabelText('Attorney involved'), { target: { value: 'NO' } });
  expect(screen.getByText('Ali Khan').closest('[hidden]')).not.toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Save and print' }));
  await waitFor(() => expect(printSection).toHaveBeenCalledWith('print-possession-active'));
  const saves = fetcher.mock.calls.filter(
    ([url, options]) => url.endsWith('/letters') && options?.method === 'POST',
  );
  expect(saves).toHaveLength(1);
  expect(JSON.parse(String(saves[0]![1]?.body))).toMatchObject({
    kind: 'Possession',
    values: expect.any(Object),
  });
});
it('requires booking or document access', () => {
  const fetcher = setup(['inventory.read']);
  expect(screen.queryByLabelText('Member name')).toBeNull();
  expect(fetcher).not.toHaveBeenCalled();
});
