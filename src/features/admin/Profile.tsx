import { errorMessage } from '../../lib/error-messages';
import { t, useLocale } from '../../lib/i18n';
import { useState, type ReactNode } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Monitor, ShieldCheck, LogOut, KeyRound } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../stores/auth';
import { usePreferences } from '../../stores/preferences';
import { api } from '../../lib/api';
import { operation } from '../../lib/contract';
import { asRows, type Row, type Operation } from '../../lib/types';
import { logout } from '../../hooks/use-auth';
import { PageHeading, Button, ErrorState } from '../../components/ui';
import { DataTable } from '../../components/DataTable';
import { OperationDialog } from '../../components/OperationDialog';
import { SignatureFooter } from '../../components/SignatureFooter';
import { ProjectLogo, useProjectBranding } from '../../components/ProjectLogo';
import {
  platform,
  enablePush,
  installationId,
  desktopUpdates,
  print,
} from '../../platform/adapter';
export default function Profile({
  showSessions = true,
  avatar,
}: {
  showSessions?: boolean;
  avatar?: ReactNode;
}) {
  useLocale();
  const user = useAuth((s) => s.user)!;
  const preferences = usePreferences();
  const printProjectId =
    user.projects?.find((project) => project.projectId === preferences.projectId)?.projectId ??
    user.projects?.[0]?.projectId;
  const printBranding = useProjectBranding(printProjectId);
  const [action, setAction] = useState<{
    operation: Operation;
    title: string;
    record?: Row;
  } | null>(null);
  const sessions = useQuery({
    queryKey: ['my-sessions'],
    queryFn: ({ signal }) => api('/auth/sessions', { signal }),
    enabled: showSessions,
  });
  const signout = useMutation({
    mutationFn: () => logout(),
    onError: (e) => toast.error(errorMessage(e)),
  });
  const updates = useQuery({
    queryKey: ['desktop-update'],
    enabled: !!desktopUpdates,
    queryFn: () => desktopUpdates!.status(),
    refetchInterval: desktopUpdates ? 5000 : false,
  });
  const push = useMutation({
    mutationFn: () =>
      enablePush(async (pushToken) => {
        const device = await api<{ id: string }>('/devices', {
          method: 'POST',
          body: { installationId: installationId(), platform: platform.name, pushToken },
        });
        localStorage.setItem('estate-device-' + user.id, device.id);
      }),
    onSuccess: () => toast.success(t('Push notifications enabled')),
    onError: (e) => toast.error(errorMessage(e)),
  });
  const updateApp = useMutation({
    mutationFn: () => desktopUpdates!.check(),
    onSuccess: () => void updates.refetch(),
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <>
      {printProjectId && (
        <header className="project-print-header">
          <ProjectLogo projectId={printProjectId} />
          <h2>{printBranding.data?.name ?? ''}</h2>
        </header>
      )}
      <PageHeading
        eyebrow={t('Your account')}
        title={t('Profile & security')}
        description={
          showSessions
            ? t('Personal preferences and control over your active sessions.')
            : t('Personal preferences and account security.')
        }
        actions={
          <Button variant="secondary" busy={signout.isPending} onClick={() => signout.mutate()}>
            <LogOut size={16} />
            {t('Sign out')}
          </Button>
        }
      />
      <div className="profile-grid">
        <section className="panel profile-card">
          {avatar ?? <span className="avatar avatar-large">{user.name[0]}</span>}
          <h2>{user.name}</h2>
          <p>{user.email}</p>
          <span className="profile-access">
            <ShieldCheck size={16} />
            {user.accountType === 'CUSTOMER'
              ? t('Customer account')
              : t('{0} granted permissions', { '0': user.permissions.length })}
          </span>
          <div className="profile-projects">
            {user.accountType === 'CUSTOMER'
              ? t('Access is limited to your linked customer records.')
              : t('{0} assigned projects', { '0': user.projects.length })}
          </div>
        </section>
        <section className="panel preferences-card">
          <h2>{t('Make yourself at home')}</h2>
          <p>{t('Choose how your workspace looks on this device.')}</p>
          <div className="theme-options">
            {(['light', 'dark', 'system'] as const).map((theme) => (
              <button
                key={theme}
                aria-pressed={preferences.theme === theme}
                onClick={() => preferences.setTheme(theme)}
              >
                <span className={'theme-preview ' + theme} />
                <strong>{t(theme.charAt(0).toUpperCase() + theme.slice(1))}</strong>
              </button>
            ))}
          </div>
          <div className="security-actions">
            <Button
              variant="secondary"
              onClick={() =>
                setAction({
                  operation: operation('post', '/auth/change-password'),
                  title: 'Change password',
                })
              }
            >
              <KeyRound size={16} />
              {t('Change password')}
            </Button>
            <Button
              variant="secondary"
              onClick={() =>
                setAction({
                  operation: operation('post', '/auth/logout-all'),
                  title: 'Sign out on every device',
                })
              }
            >
              <ShieldCheck size={16} />
              {t('Revoke all sessions')}
            </Button>
          </div>
        </section>
      </div>
      {platform.mobile && (
        <section className="panel preferences-card">
          <h2>{t('Device notifications')}</h2>
          <p>{t('Receive project reminders and payment notifications on this device.')}</p>
          <Button busy={push.isPending} onClick={() => push.mutate()}>
            {t('Enable push notifications')}
          </Button>
        </section>
      )}
      {platform.desktop && (
        <section className="panel preferences-card">
          <h2>{t('Desktop application')}</h2>
          <p>
            etihadrealestate · {t('Version')} {updates.data?.version ?? '1.0.0'}
          </p>
          <Button
            variant="secondary"
            onClick={() =>
              void Promise.resolve(print()).catch((e: Error) => toast.error(errorMessage(e)))
            }
          >
            {t('Print this view')}
          </Button>
          {updates.data?.status !== 'unconfigured' && (
            <Button
              busy={updateApp.isPending}
              onClick={() =>
                updates.data?.status === 'ready'
                  ? void desktopUpdates!.install()
                  : updateApp.mutate()
              }
            >
              {updates.data?.status === 'ready'
                ? t('Restart to install update')
                : updates.data?.status === 'available'
                  ? t('Download update')
                  : t('Check for updates')}
            </Button>
          )}
          {updates.data?.status === 'unconfigured' && (
            <p className="muted">
              {t(
                'Automatic updates are available after your administrator connects a release channel.',
              )}
            </p>
          )}
        </section>
      )}
      {showSessions && (
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>{t('Active & recent sessions')}</h2>
              <p>{t('Recognize every device with access to your account.')}</p>
            </div>
            <Monitor size={20} />
          </div>
          {sessions.isError ? (
            <ErrorState error={sessions.error} />
          ) : (
            <DataTable
              data={asRows(sessions.data)}
              columns={['platform', 'lastActivity', 'expiresAt', 'revokedAt']}
              busy={sessions.isLoading}
              controls={false}
              actions={(r) =>
                !r.revokedAt && (
                  <Button
                    variant="secondary"
                    size="small"
                    onClick={() =>
                      setAction({
                        operation: operation('delete', '/auth/sessions/{id}'),
                        title: 'Revoke session',
                        record: r,
                      })
                    }
                  >
                    {t('Revoke')}
                  </Button>
                )
              }
            />
          )}
        </section>
      )}
      <SignatureFooter printOnly />
      {action && (
        <OperationDialog
          {...action}
          onClose={() => setAction(null)}
          onSuccess={() => {
            if (['/auth/change-password', '/auth/logout-all'].includes(action.operation.path)) {
              useAuth.getState().clear();
            }
          }}
        />
      )}
    </>
  );
}
