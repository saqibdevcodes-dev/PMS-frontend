import { t, useLocale } from '../../lib/i18n';
import { useState, useEffect } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Building2,
  ChevronDown,
  ChevronsLeft,
  Menu,
  Search,
  Bell,
  Plus,
  ArrowUpRight,
  WifiOff,
} from 'lucide-react';
import { useAuth, can } from '../../stores/auth';
import { usePreferences } from '../../stores/preferences';
import { resources, actionTitle } from '../../features/resources/catalog';
import {
  canVisit,
  createOperation,
  dashboardPage,
  navigationContext,
  navigationGroups,
  reportsPage,
  workflowShortcuts,
  type NavigationPage,
} from '../../lib/navigation';
import { api, queryString } from '../../lib/api';
import { confirmDiscard } from '../../hooks/use-unsaved';
import { queryClient } from '../../lib/query';
import { type Page, type Row, type Operation, asRows } from '../../lib/types';
import { Button, Modal } from '../ui';
import { CommandPalette } from './CommandPalette';
import { OperationDialog } from '../OperationDialog';
import { UserMenu } from './UserMenu';
import { NotificationsSheet } from './NotificationsSheet';
import { BrandLogo } from '../BrandLogo';
import { SearchSelect } from '../SearchSelect';
export default function Shell() {
  useLocale();
  const user = useAuth((s) => s.user)!;
  const preferences = usePreferences();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobile, setMobile] = useState(false);
  const sidebarCollapsed = preferences.collapsed && !mobile;
  const [search, setSearch] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const linkedNotifications = new URLSearchParams(location.search).get('notifications') === '1';
  function closeNotifications() {
    setNotificationsOpen(false);
    if (linkedNotifications) {
      const params = new URLSearchParams(location.search);
      params.delete('notifications');
      navigate({ pathname: location.pathname, search: params.toString(), hash: location.hash }, { replace: true });
    }
  }
  const [projectSearch, setProjectSearch] = useState('');
  const [online, setOnline] = useState(navigator.onLine);
  const [quick, setQuick] = useState(false);
  const [action, setAction] = useState<{ operation: Operation; title: string } | null>(null);

  const { page, group, activeTo } = navigationContext(location.pathname, location.search);
  const [groupOverrides, setGroupOverrides] = useState<{
    key: string;
    open: Record<string, boolean>;
  }>({
    key: location.key,
    open: {},
  });
  const expanded = groupOverrides.key === location.key ? groupOverrides.open : {};
  const shortcuts = workflowShortcuts();
  const extraCreate = resources
    .filter(
      (resource) =>
        ['projects', 'inventory', 'customers'].includes(resource.slug) &&
        (resource.global || preferences.projectId),
    )
    .flatMap((resource) => {
      const operation = createOperation(resource.slug);
      return operation ? [{ resource, operation }] : [];
    });
  const projects = useQuery({
    queryKey: ['projects-picker', projectSearch],
    enabled: can('projects.read'),
    queryFn: ({ signal }) =>
      api<Page>(
        '/projects' +
          queryString({
            limit: 100,
            search: projectSearch,
          }),
        { signal },
      ),
  });
  const access = useQuery({
    queryKey: ['session-access'],
    queryFn: ({ signal }) => api<import('../../lib/types').User>('/auth/me', { signal }),
    refetchInterval: 300000,
  });
  useEffect(() => {
    if (access.data) useAuth.getState().setUser(access.data);
  }, [access.data]);
  const notifications = useQuery({
    queryKey: ['notifications'],
    queryFn: ({ signal }) => api<Page>('/notifications?limit=25', { signal }),
    refetchInterval: 60000,
  });
  const unread = asRows(notifications.data).filter((r) => !r.readAt).length;
  const currentProjectId = usePreferences((s) => s.projectId);
  const setProject = usePreferences((s) => s.setProject);
  const projectAssigned =
    !currentProjectId || user.projects.some((project) => project.projectId === currentProjectId);
  useEffect(() => {
    const userProjectIds = new Set((user?.projects ?? []).map((p) => p.projectId));
    if (currentProjectId && !userProjectIds.has(currentProjectId)) {
      setProject('', '');
    } else if (!currentProjectId && projects.data?.items) {
      const allowed = projects.data.items.find((p) => userProjectIds.has(String(p.id)));
      if (allowed) {
        setProject(
          String(allowed.id),
          String(allowed.name),
          String(allowed.currency ?? 'PKR'),
          String(allowed.timezone ?? 'Asia/Karachi'),
        );
      }
    }
  }, [projects.data, user?.projects, currentProjectId, setProject]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobile(false);
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        setSearch((s) => !s);
      }
    };
    const connected = () => setOnline(navigator.onLine);
    window.addEventListener('keydown', key);
    window.addEventListener('online', connected);
    window.addEventListener('offline', connected);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('online', connected);
      window.removeEventListener('offline', connected);
    };
  }, []);
  function navigationLink(item: NavigationPage, nested = false) {
    const active = activeTo === item.to;
    return (
      <Link
        key={item.to}
        to={item.to}
        onClick={() => setMobile(false)}
        className={(nested ? 'nav-sub-item' : 'nav-item') + (active ? ' active' : '')}
        aria-current={active ? 'page' : undefined}
        title={t(item.label)}
      >
        <item.icon size={nested ? 14 : 18} aria-hidden />
        <span>{t(item.label)}</span>
      </Link>
    );
  }
  async function selectProject(p: Row) {
    if (p.id !== preferences.projectId && !(await confirmDiscard())) return;
    preferences.setProject(
      String(p.id),
      String(p.name),
      String(p.currency ?? 'PKR'),
      String(p.timezone ?? 'Asia/Karachi'),
    );
    void queryClient.cancelQueries();
    setMobile(false);
  }
  return (
    <div className={'app-shell ' + (sidebarCollapsed ? 'sidebar-collapsed' : '')}>
      <a className="skip-link" href="#main-content">
        {t('Skip to content')}
      </a>
      {mobile && (
        <button
          className="sidebar-scrim"
          aria-label={t('Close navigation')}
          onClick={() => setMobile(false)}
        />
      )}
      <aside id="staff-sidebar" className={'sidebar ' + (mobile ? 'mobile-open' : '')}>
        <NavLink to="/dashboard" className="brand" aria-label="Etihad Real Estate">
          <BrandLogo className="sidebar-logo-full" decorative />
          <BrandLogo variant="symbol" className="sidebar-logo-compact" decorative />
        </NavLink>
        <div className="workspace-switchers">
          <SearchSelect
            className="project-select"
            triggerClassName="project-switcher"
            ariaLabel={t('Switch project')}
            value={preferences.projectId}
            options={(projects.data?.items ?? [])
              .filter((p) => user.projects.some((access) => access.projectId === String(p.id)))
              .map((p) => ({
                value: p.id!,
                label: String(p.name),
              }))}
            search={projectSearch}
            onSearch={setProjectSearch}
            searchLabel={t('Search projects')}
            selectedLabel={preferences.projectName}
            disabled={!can('projects.read')}
            loading={projects.isFetching}
            error={projects.isError}
            onRetry={() => void projects.refetch()}
            clearable={false}
            onChange={(value) => {
              const p = projects.data?.items.find((p) => p.id === value);
              if (p) void selectProject(p);
            }}
            triggerContent={
              <>
                <span className="project-icon">
                  <Building2 size={17} />
                </span>
                <span className="project-caption">
                  <small>{t('Project')}</small>
                  <strong>{preferences.projectName || t('Choose a project')}</strong>
                </span>
              </>
            }
          />
        </div>
        <nav className="sidebar-nav" aria-label={t('Main navigation')}>
          {navigationLink(dashboardPage)}
          {navigationGroups.map((section) => {
            const pages = section.pages.filter(canVisit);
            const active = group?.id === section.id && pages.some((item) => item.to === activeTo);
            const open =
              !sidebarCollapsed && (expanded[section.id] ?? (active || section.id === 'property'));
            if (!pages.length && (section.id !== 'administration' || !canVisit(reportsPage)))
              return null;
            return (
              <div className="nav-group" key={section.id}>
                {section.id === 'administration' &&
                  canVisit(reportsPage) &&
                  navigationLink(reportsPage)}
                {pages.length > 0 && (
                  <div className="nav-dropdown">
                    <button
                      type="button"
                      title={t(section.label)}
                      aria-expanded={open}
                      aria-controls={`navigation-${section.id}`}
                      className={`nav-item nav-dropdown-trigger${active ? ' active-parent' : ''}${open ? ' open' : ''}`}
                      onClick={() => {
                        if (sidebarCollapsed) preferences.toggleSidebar();
                        setGroupOverrides({
                          key: location.key,
                          open: { ...expanded, [section.id]: !open },
                        });
                      }}
                    >
                      <section.icon size={18} aria-hidden />
                      <span>{t(section.label)}</span>
                      <ChevronDown size={14} className="nav-chevron" aria-hidden />
                    </button>
                    <div id={`navigation-${section.id}`} hidden={!open}>
                      {open && (
                        <div className="nav-sub-menu">
                          {pages.map((item) => navigationLink(item, true))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className="workspace-note">
            <span className="live-dot" />
            <span>{t('Connected to your projects')}</span>
            <ArrowUpRight size={14} />
          </div>
          <button
            className="user-switcher"
            onClick={() => {
              navigate('/profile');
              setMobile(false);
            }}
          >
            <span className="avatar">{user.name.slice(0, 1).toUpperCase()}</span>
            <span>
              <strong>{user.name}</strong>
              <small>{t('My account & sessions')}</small>
            </span>
            <ChevronDown size={14} />
          </button>
        </div>
      </aside>
      <div className="app-main">
        <header className="topbar">
          <div className="topbar-context">
            <Button
              variant="ghost"
              size="icon"
              className="mobile-menu"
              aria-label={t('Open navigation')}
              aria-expanded={mobile}
              aria-controls="staff-sidebar"
              onClick={() => setMobile(true)}
            >
              <Menu size={20} />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="desktop-collapse"
              aria-label={t('Toggle sidebar')}
              onClick={preferences.toggleSidebar}
            >
              <ChevronsLeft size={18} />
            </Button>
            <span className="breadcrumb">
              {group && (
                <>
                  {t(group.label)} <span>/</span>{' '}
                </>
              )}
              <strong>{t(page?.label ?? 'Workspace')}</strong>
            </span>
          </div>
          <button className="global-search" onClick={() => setSearch(true)}>
            <Search size={16} />
            <span>{t('Search anything…')}</span>
            <kbd>⌘ K</kbd>
          </button>
          <div className="topbar-actions">
            <Button
              variant="ghost"
              size="icon"
              className="notification-button"
              aria-label={t('Notifications, {0} unread', { '0': unread })}
              aria-haspopup="dialog"
              aria-expanded={notificationsOpen || linkedNotifications}
              onClick={() => setNotificationsOpen(true)}
            >
              <Bell size={18} />
              {unread > 0 && <span />}
            </Button>
            <Button size="small" onClick={() => setQuick(true)}>
              <Plus size={16} />
              <span className="create-label">{t('Create')}</span>
            </Button>
            <UserMenu online={online} />
          </div>
        </header>
        {!online && (
          <div className="offline-banner" role="status">
            <WifiOff size={17} />
            {t("You're offline. Reconnect before making changes.")}
          </div>
        )}
        <main id="main-content" className="workspace">
          {projectAssigned && <Outlet key={preferences.projectId} />}
        </main>
        <footer className="workspace-footer">
          <span>
            etihadrealestate <span> / </span> v1.0
          </span>
          <span>
            <span className={online ? 'live-dot' : 'offline-dot'} />
            {online ? t('Online workspace') : t('Offline')}
          </span>
        </footer>
      </div>
      <CommandPalette open={search} onClose={() => setSearch(false)} />
      {(notificationsOpen || linkedNotifications) && <NotificationsSheet onClose={closeNotifications} />}
      <Modal
        open={quick}
        onOpenChange={setQuick}
        title={t('Start something new')}
        description={t('Actions available to you in this workspace.')}
      >
        <div className="quick-grid">
          {preferences.projectId &&
            shortcuts
              .filter(
                (item) =>
                  item.label !== 'View pending payments' && item.to !== '/customers/register',
              )
              .map((item) => (
                <button
                  key={item.to}
                  onClick={() => {
                    setQuick(false);
                    navigate(item.to);
                  }}
                >
                  <item.icon size={22} />
                  <strong>{t(item.label)}</strong>
                </button>
              ))}
          {extraCreate.map(({ resource, operation }) => (
            <button
              key={operation.id}
              onClick={() => {
                setQuick(false);
                setAction({ operation, title: actionTitle(operation, resource) });
              }}
            >
              <resource.icon size={22} />
              <strong>{t(actionTitle(operation, resource))}</strong>
            </button>
          ))}
        </div>
      </Modal>
      {action && <OperationDialog {...action} onClose={() => setAction(null)} />}
    </div>
  );
}
