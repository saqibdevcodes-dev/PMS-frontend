import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { t } from '../lib/i18n';
import { row, type Row } from '../lib/types';
import { usePreferences } from '../stores/preferences';
import { can } from '../stores/auth';
import { Button, ErrorState, Modal } from './ui';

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
        <DeleteConfirmation
          projectId={projectId}
          onClose={() => setOpen(false)}
          onDeleted={onDeleted}
        />
      )}
    </>
  );
}

function DeleteConfirmation({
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
      description="This action permanently removes the project and all properties within it."
      beforeClose={() => !deletion.isPending}
      onOpenChange={(value) => !value && onClose()}
    >
      <form
        className="modal-body"
        onSubmit={(event) => {
          event.preventDefault();
          if (confirmed && password && project.data) deletion.mutate();
        }}
      >
        <p>
          <strong>{String(project.data?.name ?? '')}</strong>
        </p>
        <p>{t('All {count} properties in this project will be permanently deleted.', { count })}</p>
        <p className="muted">
          {t(
            'Projects with financial or confirmed ownership history cannot be permanently deleted.',
          )}
        </p>
        {project.isError && (
          <ErrorState error={project.error} retry={() => void project.refetch()} />
        )}
        {deletion.isError && <ErrorState error={deletion.error} />}
        <label>
          <input
            type="checkbox"
            checked={confirmed}
            disabled={deletion.isPending || !project.data}
            onChange={(event) => setConfirmed(event.target.checked)}
          />{' '}
          {t('I understand that all properties in this project will be deleted.')}
        </label>
        <div className="form-field">
          <label htmlFor="delete-project-password">{t('Your administrator password')}</label>
          <input
            id="delete-project-password"
            type="password"
            autoComplete="current-password"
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
            disabled={!confirmed || !password || !project.data || project.isFetching}
          >
            {t('Delete project and all properties')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
