import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import Settings from '../../src/features/admin/Settings';
import { OperationDialog } from '../../src/components/OperationDialog';
import { operation } from '../../src/lib/contract';
import { navigationPages } from '../../src/lib/navigation';
import { t } from '../../src/lib/i18n';
import { usePreferences } from '../../src/stores/preferences';
import { useAuth } from '../../src/stores/auth';
import type { Row, User } from '../../src/lib/types';

vi.mock('../../src/hooks/use-unsaved', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../src/hooks/use-unsaved')>(),
  confirmDiscard: vi.fn(async () => true),
}));

const projectId = 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
const otherProject = 'dddddddd-dddd-4ddd-dddd-dddddddddddd';
const clients: QueryClient[] = [];
const response = (data: unknown) => new Response(JSON.stringify({ success: true, data }));
const failure = () => new Response(JSON.stringify({
  success: false, error: { code: 'VALIDATION_ERROR', message: 'Please check the project details and try again.' },
}), { status: 422 });

function setup(options: {
  permissions?: string[];
  noProject?: boolean;
  intercept?: (url: string, init?: RequestInit) => Response | Promise<Response> | undefined;
} = {}) {
  const permissions = options.permissions ?? ['projects.read', 'projects.update', 'settings.manage'];
  useAuth.getState().setUser({ id: 'staff', name: 'Staff', email: 'staff@example.test', permissions, projects: [] } satisfies User);
  usePreferences.setState({ projectId: options.noProject ? '' : projectId, projectName: 'River Park', currency: 'USD', timezone: 'Europe/London', language: 'en' });
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true, addEventListener() {}, removeEventListener() {} })));
  let project: Row = { id: projectId, name: 'River Park', location: 'Lahore', address: 'Office 1', phone: '+44 20 1234 5678', email: 'office@example.test', logoId: null, downPaymentPercent: '20', ndcValidityDays: 30 };
  const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
    const intercepted = options.intercept?.(url, init);
    if (intercepted) return intercepted;
    if (url.includes('/projects/')) {
      if (init?.method === 'PATCH') project = { ...project, ...JSON.parse(String(init.body)) };
      return response(url.includes(otherProject) ? { ...project, id: otherProject, name: 'Other Project' } : project);
    }
    return response({ items: [] });
  });
  vi.stubGlobal('fetch', fetcher);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  clients.push(client);
  const view = render(<QueryClientProvider client={client}><MemoryRouter><Settings /></MemoryRouter></QueryClientProvider>);
  return { ...view, client, fetcher, patches: () => fetcher.mock.calls.filter(([, init]) => init?.method === 'PATCH') };
}

async function editDetails() {
  fireEvent.click(await screen.findByRole('button', { name: 'Edit project details' }));
  return screen.findByRole('dialog');
}

async function reviewAndSubmit() {
  fireEvent.click(screen.getByRole('button', { name: 'Review changes' }));
  const submit = await screen.findByRole('button', { name: 'Confirm & submit' });
  fireEvent.click(submit);
  fireEvent.click(submit);
}

afterEach(() => {
  cleanup();
  clients.splice(0).forEach((client) => client.clear());
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  useAuth.getState().clear();
  usePreferences.setState({ projectId: '', projectName: '', language: 'en' });
});

it('names Settings and separates selected-project details, rules and personal language', async () => {
  const { fetcher } = setup();
  expect(navigationPages.find((item) => item.to === '/settings')).toMatchObject({ label: 'Settings', permissions: ['projects.read'] });
  expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeDefined();
  const details = screen.getByRole('region', { name: 'Project details' });
  const rules = screen.getByRole('region', { name: 'Project settings' });
  expect(await within(details).findByText('office@example.test')).toBeDefined();
  expect(await within(rules).findByText('Minimum advance payment')).toBeDefined();
  expect(within(details).queryByText('Minimum advance payment')).toBeNull();
  expect(screen.getByRole('region', { name: 'System language' })).toBeDefined();
  expect(fetcher.mock.calls.some(([url]) => url.includes('/companies'))).toBe(false);
});
it('localizes project labels and guidance in Urdu and Arabic', async () => {
  setup();
  await screen.findByRole('button', { name: 'Edit project details' });
  for (const language of ['ur', 'ar'] as const) {
    act(() => usePreferences.getState().setLanguage(language));
    expect(screen.getByRole('heading', { level: 1, name: t('Settings') })).toBeDefined();
    for (const label of ['Project details', 'Contact details', 'Edit project details', 'Selected project', 'These details and branding apply only to the selected project.'])
      expect(t(label)).not.toBe(label);
    expect(screen.getByRole('region', { name: t('Project details') })).toBeDefined();
  }
});
it('reviews and saves details to the displayed project and preserves regional preferences', async () => {
  const { patches } = setup();
  const dialog = await editDetails();
  expect(within(dialog).queryByLabelText('Project logo')).toBeNull();
  fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: '  River New  ' } });
  await reviewAndSubmit();
  await screen.findByText('Saved to your project');
  expect(patches()).toHaveLength(1);
  expect(patches()[0]?.[0]).toContain('/projects/' + projectId);
  expect(JSON.parse(String(patches()[0]?.[1]?.body))).toEqual({ name: 'River New', location: 'Lahore', address: 'Office 1', phone: '+44 20 1234 5678', email: 'office@example.test' });
  expect(usePreferences.getState()).toMatchObject({ projectName: 'River New', currency: 'USD', timezone: 'Europe/London' });
});
it('preserves 30-character project phone values and clears contact details', async () => {
  const { patches } = setup();
  await editDetails();
  const phone = screen.getByLabelText(/^Phone/);
  const value = '+44 (20) 1234 5678 extension 1';
  expect(value).toHaveLength(30);
  fireEvent.change(phone, { target: { value } });
  expect((phone as HTMLInputElement).value).toBe(value);
  expect(phone.getAttribute('maxLength')).toBe('30');
  for (const label of [/^Address/, /^Email/, /^Phone/])
    fireEvent.change(screen.getByLabelText(label), { target: { value: '' } });
  await reviewAndSubmit();
  await screen.findByText('Saved to your project');
  expect(JSON.parse(String(patches()[0]?.[1]?.body))).toMatchObject({ address: '', phone: '', email: '' });
});
it('blocks invalid detail fields before sending a request', async () => {
  const { patches } = setup();
  await editDetails();
  fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: ' a ' } });
  fireEvent.change(screen.getByLabelText(/^Email/), { target: { value: 'invalid' } });
  fireEvent.click(screen.getByRole('button', { name: 'Review changes' }));
  await waitFor(() => expect(screen.getAllByRole('alert').length).toBeGreaterThan(0));
  expect(screen.queryByRole('button', { name: 'Confirm & submit' })).toBeNull();
  expect(patches()).toHaveLength(0);
});
it('cancels a draft without mutation or success and reopens saved values', async () => {
  const { patches } = setup();
  await editDetails();
  fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: 'Discard this' } });
  fireEvent.click(screen.getByRole('button', { name: 'Close dialog' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(patches()).toHaveLength(0);
  await editDetails();
  expect((screen.getByLabelText(/^Name/) as HTMLInputElement).value).toBe('River Park');
});
it('retains failed input and allows correction and retry', async () => {
  let failed = false;
  const { patches } = setup({ intercept: (_url, init) => {
    if (init?.method === 'PATCH' && !failed) { failed = true; return failure(); }
  } });
  await editDetails();
  fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: 'Keep this draft' } });
  await reviewAndSubmit();
  await screen.findByRole('alert');
  fireEvent.click(screen.getByRole('button', { name: 'Back to details' }));
  expect((screen.getByLabelText(/^Name/) as HTMLInputElement).value).toBe('Keep this draft');
  await reviewAndSubmit();
  await screen.findByText('Saved to your project');
  expect(patches()).toHaveLength(2);
});
it('keeps personal language available with no selected project and sends no project requests', () => {
  const { fetcher } = setup({ noProject: true });
  expect(screen.getAllByText('Choose a project from the project selector to manage its settings.')).toHaveLength(2);
  expect(screen.getByRole('region', { name: 'System language' })).toBeDefined();
  expect(screen.queryByRole('button', { name: 'Edit project details' })).toBeNull();
  expect(fetcher).not.toHaveBeenCalled();
});
it('exposes request errors/retry while preserving personal preferences', async () => {
  let failed = true;
  setup({ intercept: (_url, init) => init?.method === 'GET' && failed ? failure() : undefined });
  const details = screen.getByRole('region', { name: 'Project details' });
  expect(await within(details).findByRole('alert')).toBeDefined();
  expect(screen.getByRole('region', { name: 'System language' })).toBeDefined();
  failed = false;
  fireEvent.click(within(details).getByRole('button', { name: 'Try again' }));
  expect(await screen.findByRole('button', { name: 'Edit project details' })).toBeDefined();
});
it('shows read-only details/rules with no mutation controls', async () => {
  setup({ permissions: ['projects.read'] });
  await screen.findByText('office@example.test');
  expect(screen.queryByRole('button', { name: 'Edit project details' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Edit project settings' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Save project logo' })).toBeNull();
});
it('explains missing read permission without requesting data', () => {
  const { fetcher } = setup({ permissions: ['settings.manage'] });
  expect(screen.getAllByText('You do not have permission to view project settings.')).toHaveLength(2);
  expect(fetcher).not.toHaveBeenCalled();
});
it('validates rule boundaries and saves only the displayed project rules', async () => {
  const { patches } = setup();
  fireEvent.click(await screen.findByRole('button', { name: 'Edit project settings' }));
  const payment = screen.getByLabelText(/^Minimum advance payment/), days = screen.getByLabelText(/^Clearance certificate validity/);
  fireEvent.change(payment, { target: { value: '101' } });
  fireEvent.change(days, { target: { value: '0' } });
  fireEvent.click(screen.getByRole('button', { name: 'Review changes' }));
  await screen.findAllByRole('alert');
  expect(patches()).toHaveLength(0);
  fireEvent.change(payment, { target: { value: '100' } });
  fireEvent.change(days, { target: { value: '365' } });
  await reviewAndSubmit();
  await screen.findByText('Saved to your project');
  expect(patches()[0]?.[0]).toContain('/projects/' + projectId + '/settings');
  expect(JSON.parse(String(patches()[0]?.[1]?.body))).toEqual({ downPaymentPercent: '100', ndcValidityDays: 365 });
});
it('closes editors on project change and ignores previous delayed saves and reads', async () => {
  let finish: ((value: Response) => void) | undefined;
  const { patches } = setup({ intercept: (_url, init) => init?.method === 'PATCH' ? new Promise<Response>((resolve) => { finish = resolve; }) : undefined });
  await editDetails();
  fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: 'Old pending save' } });
  await reviewAndSubmit();
  await waitFor(() => expect(patches()).toHaveLength(1));
  act(() => usePreferences.getState().setProject(otherProject, 'Other Project'));
  expect(screen.queryByRole('dialog')).toBeNull();
  await act(async () => finish?.(response({ id: projectId, name: 'Old pending save' })));
  expect(usePreferences.getState().projectName).toBe('Other Project');
  fireEvent.click(await screen.findByRole('button', { name: 'Edit project settings' }));
  act(() => usePreferences.getState().setProject(projectId, 'River Park'));
  expect(screen.queryByRole('dialog')).toBeNull();
});
it('binds a rules request to record.id even when a different project is selected', async () => {
  const { client, fetcher, unmount } = setup();
  unmount();
  usePreferences.getState().setProject(otherProject, 'Other Project');
  render(<QueryClientProvider client={client}><MemoryRouter><OperationDialog operation={operation('patch', '/projects/{projectId}/settings')} title="Edit project rules" record={{ id: projectId, downPaymentPercent: '0', ndcValidityDays: 1 }} onClose={() => {}} /></MemoryRouter></QueryClientProvider>);
  await reviewAndSubmit();
  await screen.findByText('Saved to your project');
  expect(fetcher.mock.calls.find(([, init]) => init?.method === 'PATCH')?.[0]).toContain('/projects/' + projectId + '/settings');
});
it('does not replace a new selection when an earlier project read completes late', async () => {
  let finish: ((value: Response) => void) | undefined;
  setup({ intercept: (url, init) => url.endsWith(projectId) && init?.method === 'GET'
    ? new Promise<Response>((resolve) => { finish = resolve; }) : undefined });
  await waitFor(() => expect(finish).toBeDefined());
  act(() => usePreferences.getState().setProject(otherProject, 'Other Project'));
  await screen.findByRole('button', { name: 'Edit project details' });
  await act(async () => finish?.(response({ id: projectId, name: 'Slow previous project', location: 'Old location' })));
  expect(screen.queryByText('Slow previous project')).toBeNull();
  expect(usePreferences.getState().projectName).toBe('Other Project');
});
