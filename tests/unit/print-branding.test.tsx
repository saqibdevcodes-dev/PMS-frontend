import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ProjectLogo } from '../../src/components/ProjectLogo';
import { usePreferences } from '../../src/stores/preferences';
import { printSection } from '../../src/platform/adapter';
vi.mock('../../src/components/ImageUpload', () => ({
  RecordImage: ({ id, alt, loading }: { id: string; alt: string; loading?: string }) => (
    <img data-image-id={id} alt={alt} data-loading={loading} />
  ),
}));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.classList.remove('print-customer-badge-active');
});
it('uses only explicitly supplied project identity and never falls back to an application logo', () => {
  usePreferences.getState().setProject('different-project', 'Wrong project');
  const { rerender } = render(<ProjectLogo logoId="garden-logo" name="Garden Homes" />);
  expect(screen.getByRole('img', { name: 'Garden Homes' }).getAttribute('data-image-id')).toBe(
    'garden-logo',
  );
  expect(screen.getByRole('img').getAttribute('data-loading')).toBe('eager');
  rerender(<ProjectLogo logoId={null} name="No artwork project" />);
  expect(screen.queryByRole('img')).toBeNull();
  expect(screen.getByText('No artwork project')).toBeDefined();
  expect(screen.queryByText('Wrong project')).toBeNull();
});
it('resolves the current project identity instead of a stale cached display name', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            success: true,
            data: { name: 'Renamed project', logoId: 'current-logo' },
          }),
        ),
    ),
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ProjectLogo projectId="correct-project" name="Old name" />
    </QueryClientProvider>,
  );
  expect(await screen.findByRole('img', { name: 'Renamed project' })).toBeDefined();
  expect(screen.queryByRole('img', { name: 'Old name' })).toBeNull();
});
it('waits for project artwork before printing a QR pass and keeps the print section active while waiting', async () => {
  const print = vi.spyOn(window, 'print').mockImplementation(() => {});
  const logo = document.createElement('span');
  logo.className = 'project-logo';
  logo.setAttribute('aria-busy', 'true');
  document.body.appendChild(logo);
  const printing = printSection('print-customer-badge-active');
  expect(document.body.classList.contains('print-customer-badge-active')).toBe(true);
  expect(print).not.toHaveBeenCalled();
  logo.setAttribute('aria-busy', 'false');
  await printing;
  expect(print).toHaveBeenCalledOnce();
  expect(document.body.classList.contains('print-customer-badge-active')).toBe(false);
  logo.remove();
});
