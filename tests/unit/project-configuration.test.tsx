import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { SchemaForm } from '../../src/components/SchemaForm';
import { OperationDialog } from '../../src/components/OperationDialog';
import { DeleteProject } from '../../src/components/DeleteProject';
import { ProjectLandUse } from '../../src/components/ProjectLandUse';
import { operation, projectRoot } from '../../src/lib/contract';
import { actionsFor, resources, actionTitle } from '../../src/features/resources/catalog';
import { useAuth } from '../../src/stores/auth';
import { usePreferences } from '../../src/stores/preferences';
import type { User } from '../../src/lib/types';

const projectId = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
const sellerId = 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
function shell(children: React.ReactNode) {
  return render(
    <MemoryRouter>
      <QueryClientProvider
        client={
          new QueryClient({
            defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
          })
        }
      >
        {children}
      </QueryClientProvider>
    </MemoryRouter>,
  );
}
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  useAuth.getState().clear();
  usePreferences.getState().setLanguage('en');
});

it('shows one account delete action and sends only the staff ID with no project selected', async () => {
  const resource = resources.find((r) => r.slug === 'users')!;
  const id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  const record = {
    id,
    name: 'New manager',
    email: 'new@example.invalid',
    projects: [],
    roles: [{ role: { name: 'Management' } }],
  };
  usePreferences.getState().setProject('', '');
  useAuth
    .getState()
    .setUser({ id: projectId, permissions: ['users.manage', 'roles.manage'] } as User);
  const deletes = actionsFor(resource, record).filter((o) => o.method === 'delete');
  expect(deletes.map((o) => o.path)).toEqual(['/users/{id}']);
  expect(
    actionsFor(resource, { ...record, id: projectId }).some((o) => o.method === 'delete'),
  ).toBe(false);
  expect(
    actionsFor(resource, { ...record, roles: [{ role: { name: 'Super Admin' } }] }).some(
      (o) => o.method === 'delete',
    ),
  ).toBe(false);
  const fetcher = vi.fn(
    async (_url: string, _init?: RequestInit) =>
      new Response(JSON.stringify({ success: true, data: { deleted: true } })),
  );
  vi.stubGlobal('fetch', fetcher);
  shell(
    <OperationDialog
      operation={deletes[0]!}
      title={actionTitle(deletes[0]!, resource)}
      record={record}
      onClose={() => {}}
    />,
  );
  expect(screen.getByText(record.email)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Delete system user' }));
  await screen.findByText('System user deleted');
  expect(fetcher.mock.calls[0]?.[0]?.endsWith('/users/' + id)).toBe(true);
  expect(fetcher.mock.calls[0]?.[1]?.method).toBe('DELETE');
});

it('explains optional project access before creating a system user', () => {
  const create = operation('post', '/users');
  expect(create.body?.required).not.toContain('projectIds');
  shell(<OperationDialog operation={create} title="Add system user" onClose={() => {}} />);
  expect(screen.getByText(/Choose projects now/)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Add project' })).toBeTruthy();
});

it('preserves a user’s Management role when editing project access', async () => {
  useAuth.getState().setUser({ permissions: ['roles.manage', 'projects.read'] } as User);
  const roleId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  const userId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  const fetcher = vi.fn(
    async (url: string, init?: RequestInit) =>
      new Response(
        JSON.stringify({
          success: true,
          data:
            init?.method === 'POST'
              ? { updated: true }
              : url.includes('/roles')
                ? { roles: [{ id: roleId, name: 'Management' }] }
                : { items: [{ id: projectId, name: 'Central' }] },
        }),
      ),
  );
  vi.stubGlobal('fetch', fetcher);
  shell(
    <OperationDialog
      operation={operation('post', '/users/{id}/access')}
      title="Change access"
      record={{ id: userId, roles: [{ role: { id: roleId } }], projects: [{ projectId }] }}
      onClose={() => {}}
    />,
  );
  await screen.findByText('Management');
  fireEvent.click(screen.getByRole('button', { name: 'Review changes' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Confirm & submit' }));
  await waitFor(() => {
    const saved = fetcher.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(JSON.parse(String(saved?.[1]?.body))).toEqual({
      roleIds: [roleId],
      projectIds: [projectId],
    });
  });
});

it('keeps an existing project seller selected while editing and submits a reusable contact identity', async () => {
  usePreferences.getState().setProject(projectId, 'Project');
  useAuth.getState().setUser({ permissions: ['projects.read', 'projects.update'] } as User);
  const fetcher = vi.fn(
    async (url: string, init?: RequestInit) =>
      new Response(
        JSON.stringify({
          success: true,
          data:
            init?.method === 'PATCH'
              ? { id: projectId }
              : url.includes('project-sellers')
                ? {
                    items: [
                      {
                        id: sellerId,
                        name: 'Landowner',
                        phone: '03001234567',
                        project: { name: 'Project' },
                      },
                    ],
                    pagination: { totalPages: 1 },
                  }
                : { configured: false },
        }),
      ),
  );
  vi.stubGlobal('fetch', fetcher);
  shell(
    <OperationDialog
      operation={operation('patch', projectRoot)}
      title="Edit project"
      record={{ id: projectId, name: 'Project', location: 'Multan', defaultSellerId: sellerId }}
      onClose={() => {}}
    />,
  );
  const seller = await screen.findByLabelText('Seller (purchase)');
  await waitFor(() => expect((seller as HTMLSelectElement).value).toBe(sellerId));
  fireEvent.click(screen.getByRole('button', { name: 'Review changes' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Confirm & submit' }));
  await waitFor(() => {
    const saved = fetcher.mock.calls.find(([, init]) => init?.method === 'PATCH');
    expect(JSON.parse(String(saved?.[1]?.body))).toMatchObject({ seller: { id: sellerId } });
  });
});

it('normalizes the new project seller as an object rather than losing its contact fields', async () => {
  const submit = vi.fn();
  const schema = operation('post', '/projects').body!;
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(
          JSON.stringify({ success: true, data: { items: [], pagination: { totalPages: 1 } } }),
        ),
    ),
  );
  shell(
    <SchemaForm
      schema={{ type: 'object', properties: { seller: schema.properties!.seller! } }}
      operationPath={projectRoot}
      onSubmit={submit}
    />,
  );
  fireEvent.change(screen.getByLabelText('Seller (purchase) contact'), { target: { value: 'new' } });
  fireEvent.change(screen.getByLabelText('Seller (purchase) name'), { target: { value: 'New landowner' } });
  fireEvent.change(screen.getByLabelText('Seller (purchase) phone'), { target: { value: '03001234567' } });
  fireEvent.click(screen.getByRole('button', { name: 'Review changes' }));
  await waitFor(() =>
    expect(submit).toHaveBeenCalledWith({
      seller: { name: 'New landowner', phone: '03001234567' },
    }),
  );
});

it('warns about every project property and sends the signed-in administrator password only after explicit confirmation', async () => {
  useAuth.getState().setUser({ permissions: ['users.manage'] } as User);
  usePreferences.getState().setProject(projectId, 'Project');
  const onDeleted = vi.fn();
  const fetcher = vi.fn(
    async (_url: string, init?: RequestInit) =>
      new Response(
        JSON.stringify({
          success: true,
          data:
            init?.method === 'DELETE'
              ? { deleted: true }
              : { name: 'Project', _count: { units: 12 } },
        }),
      ),
  );
  vi.stubGlobal('fetch', fetcher);
  shell(<DeleteProject projectId={projectId} onDeleted={onDeleted} />);
  fireEvent.click(screen.getByRole('button', { name: 'Delete project' }));
  await screen.findByText('All 12 properties in this project will be permanently deleted.');
  const remove = screen.getByRole('button', { name: 'Delete project and all properties' });
  expect((remove as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(screen.getByLabelText('Your administrator password'), {
    target: { value: 'OwnPassword123!' },
  });
  expect((remove as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(remove);
  await waitFor(() => expect(onDeleted).toHaveBeenCalledOnce());
  const call = fetcher.mock.calls.find(([, init]) => init?.method === 'DELETE');
  expect(JSON.parse(String(call?.[1]?.body))).toEqual({
    password: 'OwnPassword123!',
    confirmDeleteProperties: true,
    expectedPropertyCount: 12,
  });
  expect(usePreferences.getState().projectId).toBe('');
});

it('shows purchased land and named non-plot allocations on the overview', async () => {
  useAuth.getState().setUser({ permissions: ['projects.read'] } as User);
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            success: true,
            data: {
              landUse: {
                configured: true,
                purchasedArea: '100.00',
                nonPlotArea: '20.00',
                netPlotArea: '80.00',
                plannedPlotArea: '75.00',
                unallocatedArea: '5.00',
                areaUnit: 'marla',
                allocations: [{ name: 'Park', area: '20' }],
              },
            },
          }),
        ),
    ),
  );
  shell(<ProjectLandUse projectId={projectId} />);
  await screen.findByText('100.00 marla');
  expect(screen.getByText('80.00 marla')).toBeDefined();
  expect(screen.getByText('Park: 20 marla')).toBeDefined();
});

it('shows unconfigured land on the overview and opens a dedicated wastage editor', async () => {
  useAuth.getState().setUser({ permissions: ['projects.read', 'projects.update'] } as User);
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            success: true,
            data: {
              id: projectId,
              name: 'Project',
              plannedPlotCount: 20,
              plannedPlotArea: '100',
              plotAreaUnit: 'marla',
              purchasedArea: null,
              nonPlotAreas: [],
              landUse: { configured: false },
            },
          }),
        ),
    ),
  );
  shell(<ProjectLandUse projectId={projectId} />);
  expect(screen.getByRole('region', { name: 'Project land use' })).toBeDefined();
  const configure = await screen.findByRole('button', { name: 'Configure land & wastage' });
  await waitFor(() => expect((configure as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(configure);
  expect(await screen.findByLabelText(/Total project area/)).toBeDefined();
  expect(screen.getByText('Wastage', { exact: true })).toBeDefined();
  expect(screen.queryByLabelText('Seller (purchase) contact')).toBeNull();
});

it('previews mixed-unit wastage and submits an empty array when the last entry is removed', async () => {
  const submit = vi.fn();
  const { properties } = operation('patch', projectRoot).body!;
  const keys = ['purchasedArea', 'plotAreaUnit', 'marlaSquareFeet', 'nonPlotAreas'];
  shell(
    <SchemaForm
      schema={{
        type: 'object',
        properties: Object.fromEntries(keys.map((key) => [key, properties![key]!])),
      }}
      operationPath={projectRoot}
      initial={{ purchasedArea: '100', plotAreaUnit: 'marla', nonPlotAreas: [] }}
      onSubmit={submit}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Add wastage' }));
  const unit = screen.getByRole('combobox', { name: 'Wastage unit' });
  expect(unit.textContent).toContain('Marla');
  fireEvent.click(unit);
  fireEvent.click(await screen.findByRole('option', { name: 'Kanal' }));
  fireEvent.change(screen.getByLabelText(/Wastage reason/), { target: { value: 'Roads' } });
  fireEvent.change(screen.getByLabelText(/Wastage area/), { target: { value: '1.5' } });
  expect(await screen.findByText('70.00 marla')).toBeDefined();
  expect(screen.getByText('30.00%')).toBeDefined();
  fireEvent.click(screen.getByRole('button', { name: 'Review changes' }));
  await waitFor(() =>
    expect(submit).toHaveBeenLastCalledWith({
      purchasedArea: '100',
      plotAreaUnit: 'marla',
      nonPlotAreas: [{ name: 'Roads', area: '1.5', unit: 'kanal' }],
    }),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Remove wastage 1' }));
  expect(await screen.findByText('100.00 marla')).toBeDefined();
  fireEvent.click(screen.getByRole('button', { name: 'Review changes' }));
  await waitFor(() =>
    expect(submit).toHaveBeenLastCalledWith({
      purchasedArea: '100',
      plotAreaUnit: 'marla',
      nonPlotAreas: [],
    }),
  );
});
