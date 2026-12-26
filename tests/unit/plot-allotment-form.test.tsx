import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import PlotAllotmentForm from '../../src/features/forms/PlotAllotmentForm';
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
        <PlotAllotmentForm />
      </QueryClientProvider>
    </MemoryRouter>,
  );
  return fetcher;
}

it('keeps repeated allottee and payment details consistent and prints without changing records', async () => {
  const fetcher = setup();
  await screen.findByText('Garden Home', { selector: 'h2' });
  for (const [label, value] of [
    ['Applicant full name', 'Sara Khan'],
    ['Applicant CNIC', '35202-1234567-1'],
    ['Total plot price', 'PKR 12,000,000'],
    ['Advance payment received', 'PKR 2,000,000'],
  ])
    fireEvent.change(screen.getByLabelText(label!), { target: { value } });
  expect(screen.getAllByText('Sara Khan')).toHaveLength(3);
  expect(screen.getAllByText('PKR 12,000,000')).toHaveLength(2);
  expect(screen.getAllByText('PKR 2,000,000')).toHaveLength(2);
  expect(document.querySelectorAll('.allotment-paper')).toHaveLength(3);
  expect(screen.queryByText(/Muhammad Jamil|Taiba City Phase I/)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Save and print' }));
  await waitFor(() => expect(printSection).toHaveBeenCalledWith('print-allotment-active'));
  const saves = fetcher.mock.calls.filter(
    ([url, options]) => url.endsWith('/letters') && options?.method === 'POST',
  );
  expect(saves).toHaveLength(1);
  expect(JSON.parse(String(saves[0]![1]?.body))).toMatchObject({
    kind: 'Allotment',
    values: expect.any(Object),
  });
});
it('requires allotment or document access before fetching project branding', () => {
  const fetcher = setup(['inventory.read']);
  expect(screen.queryByLabelText('Applicant full name')).toBeNull();
  expect(fetcher).not.toHaveBeenCalled();
});
