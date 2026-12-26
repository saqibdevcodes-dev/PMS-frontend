import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ProjectBranding } from '../../src/features/admin/ProjectBranding';
import { usePreferences } from '../../src/stores/preferences';
import { toast } from 'sonner';

vi.mock('../../src/components/ImageUpload', () => ({ ImageUpload: ({ value, onChange, disabled, onBusy }: {
  value: string; onChange: (value: string) => void; disabled: boolean; onBusy: (busy: boolean) => void;
}) => <div><input aria-label="Project logo upload" value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} />
  <button disabled={disabled} onClick={() => onBusy(true)}>Start upload</button>
  <button onClick={() => onBusy(false)}>Finish upload</button></div> }));
vi.mock('../../src/components/ProjectLogo', () => ({ ProjectLogo: ({ logoId, name }: { logoId: string | null; name: string }) => <span>{name}: {logoId ?? 'Default logo'}</span> }));
vi.mock('sonner', () => ({ toast: { success: vi.fn() } }));

const projectId = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
const clients: QueryClient[] = [];
function setup(fetcher = vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify({ success: true, data: {} })))) {
  usePreferences.getState().setLanguage('en');
  usePreferences.getState().setProject(projectId, 'Acme');
  vi.stubGlobal('fetch', fetcher);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(client);
  const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { ...render(<ProjectBranding projectId={projectId} name="Acme" initialLogo={null} />, { wrapper }), fetcher };
}

afterEach(() => { cleanup(); clients.splice(0).forEach((client) => client.clear()); vi.unstubAllGlobals(); vi.clearAllMocks(); });

it('saves the submitted logo to its project and explains project-specific printing', async () => {
  const { fetcher } = setup();
  expect(screen.getByText(/this project's receipts/)).toBeDefined();
  expect(screen.getByText(/Use PNG or JPEG/)).toBeDefined();
  fireEvent.change(screen.getByLabelText('Project logo upload'), { target: { value: 'new-logo' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save project logo' }));
  await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Project logo saved'));
  expect(fetcher.mock.calls[0]?.[0]).toContain('/projects/' + projectId);
  expect(JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body))).toEqual({ logoId: 'new-logo' });
  expect((screen.getByRole('button', { name: 'Save project logo' }) as HTMLButtonElement).disabled).toBe(true);
});

it('keeps an unsuccessful logo draft and displays an error without a success claim', async () => {
  setup(vi.fn(async () => new Response(JSON.stringify({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Choose another logo.' } }), { status: 422 })));
  fireEvent.change(screen.getByLabelText('Project logo upload'), { target: { value: 'failed-logo' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save project logo' }));
  expect(await screen.findByRole('alert')).toBeDefined();
  expect((screen.getByLabelText('Project logo upload') as HTMLInputElement).value).toBe('failed-logo');
  expect(toast.success).not.toHaveBeenCalled();
});

it('blocks saves during upload and duplicate pending saves, and cancels a draft', async () => {
  let finish: ((value: Response) => void) | undefined;
  const fetcher = vi.fn(() => new Promise<Response>((resolve) => { finish = resolve; }));
  setup(fetcher);
  fireEvent.change(screen.getByLabelText('Project logo upload'), { target: { value: 'new-logo' } });
  fireEvent.click(screen.getByRole('button', { name: 'Start upload' }));
  const save = screen.getByRole('button', { name: 'Save project logo' }) as HTMLButtonElement;
  expect(save.disabled).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Finish upload' }));
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect((screen.getByLabelText('Project logo upload') as HTMLInputElement).value).toBe('');
  fireEvent.change(screen.getByLabelText('Project logo upload'), { target: { value: 'submitted-logo' } });
  fireEvent.click(save);
  fireEvent.click(save);
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));
  expect(save.disabled).toBe(true);
  await act(async () => finish?.(new Response(JSON.stringify({ success: true, data: {} }))));
});

it('resets drafts on project changes and prevents old completions replacing the new project logo', async () => {
  let finish: ((value: Response) => void) | undefined;
  const { rerender } = setup(vi.fn(() => new Promise<Response>((resolve) => { finish = resolve; })));
  fireEvent.change(screen.getByLabelText('Project logo upload'), { target: { value: 'old-draft' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save project logo' }));
  await waitFor(() => expect(finish).toBeDefined());
  usePreferences.getState().setProject("bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb", "New Project");
  rerender(<ProjectBranding projectId="bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb" name="New Project" initialLogo="new-project-logo" />);
  expect((screen.getByLabelText('Project logo upload') as HTMLInputElement).value).toBe('new-project-logo');
  await act(async () => finish?.(new Response(JSON.stringify({ success: true, data: {} }))));
  expect((screen.getByLabelText('Project logo upload') as HTMLInputElement).value).toBe('new-project-logo');
  expect(toast.success).not.toHaveBeenCalled();
});

it('offers a preview without mutation controls for read-only project settings', () => {
  const { rerender } = setup();
  rerender(<ProjectBranding projectId={projectId} name="Acme" initialLogo={null} editable={false} />);
  expect(screen.getByText('Acme: Default logo')).toBeDefined();
  expect(screen.queryByLabelText('Project logo upload')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Save project logo' })).toBeNull();
});
