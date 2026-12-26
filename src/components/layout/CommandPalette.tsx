import { t, useLocale } from '../../lib/i18n';
import { useState, useEffect } from 'react';
import { Command } from 'cmdk';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Search, ArrowUpRight, FileText } from 'lucide-react';
import { resources } from '../../features/resources/catalog';
import { canVisit, navigationPages } from '../../lib/navigation';
import { usePreferences } from '../../stores/preferences';
import { useAuth } from '../../stores/auth';
import { api, queryString } from '../../lib/api';
import { projectRoot, resolvePath } from '../../lib/contract';
import { Modal } from '../ui';
type Suggestion = {
  kind: 'customers' | 'inventory' | 'bookings' | 'letters';
  id: string;
  title: string;
  detail: string;
};
export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  return open ? <ProjectSearch onClose={onClose} /> : null;
}
function ProjectSearch({ onClose }: { onClose: () => void }) {
  useLocale();
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const projectId = usePreferences((s) => s.projectId);
  const user = useAuth((s) => s.user);
  const navigate = useNavigate();
  const term = search.trim().replace(/\s+/gu, ' ').toLowerCase();
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(term), 250);
    return () => clearTimeout(timer);
  }, [term]);
  const targets = resources.filter(
    (r) =>
      ['customers', 'inventory', 'bookings'].includes(r.slug) &&
      user?.permissions.includes(r.permission),
  );
  const letters = user?.permissions.includes('documents.manage');
  const eligible =
    !!projectId && (targets.length > 0 || letters) && (term.length >= 2 || /^\d$/.test(term));
  const ready = eligible && term === debounced;
  const query = useQuery({
    queryKey: [
      'global-search',
      projectId,
      user?.id,
      targets.map((r) => r.slug),
      letters,
      ready ? term : '',
    ],
    enabled: ready,
    queryFn: ({ signal }) =>
      api<Suggestion[]>(
        resolvePath(projectRoot + '/search', { projectId }) + queryString({ q: term }),
        { signal },
      ),
    retry: false,
    gcTime: 60_000,
  });
  const hits = ready ? (query.data ?? []) : [];
  const loading = eligible && (!ready || query.isLoading);
  const failed = ready && query.isError;
  const pages = navigationPages.filter(
    (n) => canVisit(n) && [n.label, t(n.label)].some((label) => label.toLowerCase().includes(term)),
  );
  function go(path: string) {
    navigate(path);
    onClose();
  }
  return (
    <Modal
      open
      onOpenChange={(v) => !v && onClose()}
      title={t('Find your next move')}
      description={t("Search your current project's records or jump to a module.")}
    >
      <Command className="command" shouldFilter={false}>
        <div className="command-search">
          <Search size={20} />
          <Command.Input
            autoFocus
            maxLength={120}
            value={search}
            onValueChange={setSearch}
            placeholder={t('Search customers, properties, bookings…')}
          />
        </div>
        <Command.List>
          {loading && <Command.Loading>{t('Loading records')}</Command.Loading>}
          {failed && <p role="status">{t('Unable to load this information.')}</p>}
          {!loading && !failed && !hits.length && !pages.length && (
            <Command.Empty>{t('No matching records or pages.')}</Command.Empty>
          )}
          {Array.from(new Set(hits.map((hit) => hit.kind))).map((kind) => {
            const resource = targets.find((r) => r.slug === kind);
            if (!resource && kind !== 'letters') return null;
            const Icon = resource?.icon ?? FileText;
            return (
              <Command.Group key={kind} heading={t(resource?.label ?? 'Letters')}>
                {hits
                  .filter((hit) => hit.kind === kind)
                  .map((hit) => {
                    const id = encodeURIComponent(hit.id);
                    const forms: Record<string, string> = {
                      Allotment: '/forms/plot-allotment',
                      Possession: '/forms/possession',
                      Transfer: '/forms/transfer',
                    };
                    const path =
                      kind === 'letters'
                        ? `${forms[hit.detail] ?? '/notices'}?letter=${id}`
                        : kind === 'customers'
                          ? `/customers/${id}`
                          : `/${kind}?record=${id}`;
                    return (
                      <Command.Item key={hit.id} value={path} onSelect={() => go(path)}>
                        <Icon size={17} />
                        <span>{hit.title}</span>
                        <small>{hit.detail}</small>
                      </Command.Item>
                    );
                  })}
              </Command.Group>
            );
          })}
          {!loading && pages.length > 0 && (
            <Command.Group heading={t('Go to')}>
              {pages.map((n) => (
                <Command.Item key={n.to} value={n.to} onSelect={() => go(n.to)}>
                  <n.icon size={17} />
                  <span>{t(n.label)}</span>
                  <ArrowUpRight size={14} />
                </Command.Item>
              ))}
            </Command.Group>
          )}
        </Command.List>
        <div className="command-footer">
          <span>{t('↑ ↓ to navigate')}</span>
          <span>{t('↵ to open')}</span>
          <span>{t('esc to close')}</span>
        </div>
      </Command>
    </Modal>
  );
}
