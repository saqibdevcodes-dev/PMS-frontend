import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { t } from '../../lib/i18n';
import { ImageUpload } from '../../components/ImageUpload';
import { ProjectLogo } from '../../components/ProjectLogo';
import { Button, ErrorState } from '../../components/ui';
import { useUnsavedChanges } from '../../hooks/use-unsaved';
import { toast } from 'sonner';
import { usePreferences } from '../../stores/preferences';

type ProjectBrandingProps = {
  projectId: string;
  name: string;
  initialLogo: string | null;
  editable?: boolean;
};

export function ProjectBranding(props: ProjectBrandingProps) {
  return <ProjectBrandingEditor key={props.projectId} {...props} />;
}

function ProjectBrandingEditor({
  projectId,
  name,
  initialLogo,
  editable = true,
}: ProjectBrandingProps) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState({ logo: initialLogo ?? '', saved: initialLogo ?? '' });
  const [busy, setBusy] = useState(false);
  const [uploadKey, setUploadKey] = useState(0);
  const saving = useRef(false);
  const dirty = draft.logo !== draft.saved;
  useUnsavedChanges(dirty && editable);
  useEffect(() => {
    setDraft((current) => current.logo === current.saved
      ? { logo: initialLogo ?? '', saved: initialLogo ?? '' }
      : current);
  }, [initialLogo]);
  const save = useMutation({
    mutationFn: (logoId: string) =>
      api('/projects/' + projectId, { method: 'PATCH', body: { logoId: logoId || null } }),
    onSuccess: (_data, logoId) => {
      setDraft((current) => ({ ...current, saved: logoId }));
      if (usePreferences.getState().projectId === projectId) toast.success(t('Project logo saved'));
      void queryClient.invalidateQueries();
    },
    onSettled: () => { saving.current = false; },
  });
  return (
    <section className="project-branding-card settings-branding" aria-labelledby="project-branding-title">
      <div className="project-branding-header">
        <h3 id="project-branding-title">{t('Project branding')}</h3>
        <p>{t("Use this logo on this project's receipts, vouchers, statements and generated documents.")}</p>
        {editable && <p>{t('Use PNG or JPEG for a logo that also appears in printed documents.')}</p>}
      </div>
      <div className="project-branding-grid">
        {editable && (
          <div className="project-branding-upload">
            <ImageUpload
              key={uploadKey}
              purpose="PROJECT_LOGO"
              value={draft.logo}
              onChange={(logo) => {
                save.reset();
                setDraft((current) => ({ ...current, logo }));
              }}
              label={t('Project logo')}
              disabled={save.isPending}
              onBusy={setBusy}
              minHeight={160}
            />
          </div>
        )}
        <div className="project-branding-preview">
          <small className="project-branding-preview-label">{t('Document preview')}</small>
          <div className="project-branding-preview-box">
            <ProjectLogo logoId={draft.logo || null} name={name} className="project-branding-logo" />
            <div className="project-branding-meta">
              <strong className="project-branding-name">{name}</strong>
              <span className="project-branding-hint">
                {t('The default logo is used when no project logo is selected.')}
              </span>
            </div>
          </div>
        </div>
      </div>
      {save.error && <ErrorState error={save.error} />}
      {editable && (
        <footer className="project-branding-footer">
          <Button
            data-testid="settings-project-logo-cancel"
            variant="secondary"
            disabled={!dirty || busy || save.isPending}
            onClick={() => {
              save.reset();
              setDraft((current) => ({ ...current, logo: current.saved }));
              setUploadKey((key) => key + 1);
            }}
          >
            {t('Cancel')}
          </Button>
          <Button
            data-testid="settings-project-logo-save"
            disabled={!dirty || busy}
            busy={save.isPending}
            onClick={() => {
              if (saving.current || busy || !dirty) return;
              saving.current = true;
              save.mutate(draft.logo);
            }}
          >
            {t('Save project logo')}
          </Button>
        </footer>
      )}
    </section>
  );
}
