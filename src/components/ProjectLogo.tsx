import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { RecordImage } from './ImageUpload';
import { t } from '../lib/i18n';

export function useProjectBranding(projectId?: string, enabled = true) {
  return useQuery({
    queryKey: ['project-branding', projectId],
    enabled: Boolean(projectId) && enabled,
    queryFn: ({ signal }) =>
      api<{ name: string; logoId: string | null; printLogo?: boolean; printProjectName?: boolean }>(
        `/projects/${projectId}/branding`,
        { signal },
      ),
    staleTime: 60000,
  });
}

// Use a supplied logo ID in customer views; staff may look up branding by project.
type ProjectLogoProps = {
  projectId?: string;
  logoId?: string | null;
  name?: string;
  className?: string;
  background?: 'theme' | 'light' | 'dark';
};
export function ProjectLogo(props: ProjectLogoProps) {
  return props.logoId !== undefined ? (
    <ProjectArtwork {...props} />
  ) : (
    <ProjectLogoLookup {...props} />
  );
}
function ProjectLogoLookup(props: ProjectLogoProps) {
  const branding = useProjectBranding(props.projectId);
  return (
    <ProjectArtwork
      {...props}
      logoId={branding.data?.logoId ?? null}
      name={branding.data?.name || props.name}
      busy={branding.isFetching}
    />
  );
}
function ProjectArtwork({
  projectId,
  logoId,
  name,
  className = '',
  busy = false,
}: ProjectLogoProps & { busy?: boolean }) {
  const imageId = logoId;
  const projectName = name || t('Project');
  return (
    <span className={'project-logo ' + className} aria-busy={busy} data-project-id={projectId}>
      {imageId ? (
        <RecordImage
          id={imageId}
          alt={projectName}
          className="project-logo-image"
          loading="eager"
          fallback={<span className="project-logo-name">{projectName}</span>}
        />
      ) : (
        <span className="project-logo-name">{projectName}</span>
      )}
    </span>
  );
}
