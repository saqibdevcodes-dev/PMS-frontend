import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Shell from '../../src/components/layout/Shell';
import { usePreferences } from '../../src/stores/preferences';
import { useAuth } from '../../src/stores/auth';
import { resources } from '../../src/features/resources/catalog';
import { operations } from '../../src/lib/contract';
import type { User } from '../../src/lib/types';

vi.mock('../../src/components/layout/CommandPalette', () => ({ CommandPalette: () => null }));
const assigned = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
const foreign = 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
const clients: QueryClient[] = [];
const user: User = { id: 'staff', name: 'Staff', email: 'staff@test.invalid', permissions: ['projects.read'], projects: [{ projectId: assigned }] };
function setup() {
  useAuth.getState().setUser(user);
  usePreferences.setState({ projectId: '', projectName: '', language: 'en' });
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false, addEventListener() {}, removeEventListener() {} })));
  const fetcher = vi.fn(async (url: string) => new Response(JSON.stringify({ success: true, data: url.endsWith('/auth/me') ? user : { items: url.includes('/projects') ? [{ id: assigned, name: 'Assigned project' }, { id: foreign, name: 'Foreign project' }] : [] } })));
  vi.stubGlobal('fetch', fetcher);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  clients.push(client);
  render(<QueryClientProvider client={client}><MemoryRouter><Routes><Route element={<Shell />}><Route index element={<p>Protected project page</p>} /></Route></Routes></MemoryRouter></QueryClientProvider>);
  return fetcher;
}
afterEach(() => {
  cleanup(); clients.splice(0).forEach((client) => client.clear());
  useAuth.getState().clear(); localStorage.clear(); vi.unstubAllGlobals();
  usePreferences.setState({ projectId: '', projectName: '', language: 'en' });
});
it('upgrades persisted preferences without obsolete organizational keys or losing project/personal choices', async () => {
  localStorage.setItem('estate-preferences-v1', JSON.stringify({ state: { companyId: 'obsolete', companyName: 'Old', projectId: assigned, projectName: 'Assigned project', language: 'ar', theme: 'dark', currency: 'USD', timezone: 'Europe/London', collapsed: true }, version: 0 }));
  await usePreferences.persist.rehydrate();
  expect(usePreferences.getState()).toMatchObject({ projectId: assigned, projectName: 'Assigned project', language: 'ar', theme: 'dark', currency: 'USD', timezone: 'Europe/London', collapsed: true });
  expect(usePreferences.getState()).not.toHaveProperty('companyId');
  expect(localStorage.getItem('estate-preferences-v1')).not.toContain('company');
});
it('selects an assigned project without a company prerequisite or filter', async () => {
  const fetcher = setup();
  await waitFor(() => expect(usePreferences.getState().projectId).toBe(assigned));
  expect(screen.getByRole('combobox', { name: 'Switch project' })).toBeDefined();
  expect(screen.queryByRole('combobox', { name: 'Switch company' })).toBeNull();
  expect(screen.queryByRole('link', { name: 'Companies' })).toBeNull();
  expect(fetcher.mock.calls.some(([url]) => /companies|companyId/.test(url))).toBe(false);
});
it('clears a revoked selection and stops showing its project name', async () => {
  setup();
  await waitFor(() => expect(usePreferences.getState().projectId).toBe(assigned));
  act(() => useAuth.getState().setUser({ ...user, projects: [] }));
  await waitFor(() => expect(usePreferences.getState().projectId).toBe(''));
  expect(screen.queryByText('Assigned project')).toBeNull();
});
it('has no company resource or generated operation for generic CRUD routes to resolve', () => {
  expect(resources.some((resource) => resource.slug === 'companies')).toBe(false);
  expect(operations.some((operation) => operation.path.startsWith('/companies'))).toBe(false);
});
