import { useEffect, useState } from 'react';
import { AlertTriangle, ShieldCheck } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { t } from '../lib/i18n';
import { row, type Row } from '../lib/types';
import { usePreferences } from '../stores/preferences';
import { can } from '../stores/auth';
import { Button, ErrorState, Modal, Skeleton } from './ui';
import './delete-project.css';

export function DeleteProject({
  projectId,
  onDeleted,
}: {
  projectId: string;
  onDeleted: () => void;
}) {
  const [open, setOpen] = useState(false);
  if (!can('users.manage')) return null;
  return (
    <>
      <Button variant="danger" size="small" onClick={() => setOpen(true)}>
        {t('Delete project')}
      </Button>
      {open && (
        <DeleteProjectDialog
          projectId={projectId}
          onClose={() => setOpen(false)}
          onDeleted={onDeleted}
        />
      )}
    </>
  );
}

export function DeleteProjectDialog({
  projectId,
  onClose,
  onDeleted,
}: {
  projectId: string;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const [password, setPassword] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const client = useQueryClient();
  const project = useQuery({
    queryKey: ['project-delete-preview', projectId],
    queryFn: ({ signal }) => api<Row>(`/projects/${projectId}`, { signal }),
    staleTime: 0,
  });
  const count = Number(row(project.data?._count).units ?? 0);
  useEffect(() => setConfirmed(false), [count]);
  const deletion = useMutation({
    mutationFn: () =>
      api(`/projects/${projectId}`, {
        method: 'DELETE',
        body: {
          password,
          confirmDeleteProperties: true,
          expectedPropertyCount: count,
        },
      }),
    onSuccess: () => {
      setPassword('');
      if (usePreferences.getState().projectId === projectId)
        usePreferences.getState().setProject('', '');
      client.removeQueries({ queryKey: ['project-detail', projectId] });
      void client.invalidateQueries();
      onDeleted();
    },
    onError: () => {
      setPassword('');
      setConfirmed(false);
      void project.refetch();
    },
  });
  return (
    <Modal
      open
      title="Delete project"
      className="project-delete-modal"
      description="This action permanently removes the project and all properties within it."
      beforeClose={() => !deletion.isPending}
      onOpenChange={(value) => !value && onClose()}
    >
      <form
        className="modal-body project-delete-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (
            confirmed &&
            password &&
            project.data &&
            !project.isFetching &&
            !project.isError &&
            !deletion.isPending
          )
            deletion.mutate();
        }}
      >
        {project.isLoading ? (
          <Skeleton rows={2} />
        ) : (
          project.data && (
            <section className="project-delete-impact" aria-label={t('Delete project')}>
              <AlertTriangle size={20} aria-hidden="true" />
              <div>
                <h3>{String(project.data?.name ?? '')}</h3>
                <p className="project-delete-property-count">
                  {t('All {count} properties in this project will be permanently deleted.', {
                    count,
                  })}
                </p>
                <p>
                  {t(
                    'Associated customers, documents, draft bookings and project settings will also be removed.',
                  )}
                </p>
                <strong className="project-delete-warning">
                  {t('Warning: This action cannot be undone')}
                </strong>
              </div>
            </section>
          )
        )}
        <p className="project-delete-protection">
          <ShieldCheck size={16} aria-hidden="true" />
          <span>
            {t(
              'Projects with financial or confirmed ownership history cannot be permanently deleted.',
            )}
          </span>
        </p>
        {project.isError && (
          <ErrorState error={project.error} retry={() => void project.refetch()} />
        )}
        {deletion.isError && <ErrorState error={deletion.error} />}
        <label className="project-delete-acknowledgement">
          <input
            type="checkbox"
            checked={confirmed}
            disabled={deletion.isPending || !project.data || project.isFetching || project.isError}
            onChange={(event) => setConfirmed(event.target.checked)}
          />
          <span>{t('I understand that all properties in this project will be deleted.')}</span>
        </label>
        <div className="form-field">
          <label htmlFor="delete-project-password">{t('Your administrator password')}</label>
          <input
            id="delete-project-password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            disabled={deletion.isPending}
            onChange={(event) => setPassword(event.target.value)}
          />
        </div>
        <div className="form-footer">
          <Button type="button" variant="secondary" disabled={deletion.isPending} onClick={onClose}>
            {t('Cancel')}
          </Button>
          <Button
            type="submit"
            variant="danger"
            busy={deletion.isPending}
            disabled={
              !confirmed || !password || !project.data || project.isFetching || project.isError
            }
          >
            {t('Delete project and all properties')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
