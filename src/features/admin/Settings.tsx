import { Numbering } from './Numbering';
import { t, useLocale } from '../../lib/i18n';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { usePreferences } from '../../stores/preferences';
import { can, useAuth } from '../../stores/auth';
import { api } from '../../lib/api';
import { operation, projectRoot } from '../../lib/contract';
import { row, type Operation, type Row } from '../../lib/types';
import { Button, PageHeading, ErrorState, Skeleton } from '../../components/ui';
import { OperationDialog } from '../../components/OperationDialog';
import { LanguageSelector } from '../../components/LanguageSelector';
import { SlidersHorizontal, Percent, CalendarCheck, Pencil, Building2 } from 'lucide-react';
import { ProjectBranding } from './ProjectBranding';

function projectDetailsOperation(): Operation {
  const source = operation('patch', '/projects/{projectId}');
  const properties = source.body?.properties ?? {};
  const emailPattern = properties.email?.anyOf?.find((field) => field.format === 'email')?.pattern;
  return {
    ...source,
    body: {
      ...source.body,
      required: ['name', 'location', 'address', 'phone', 'email'],
      properties: {
        ...Object.fromEntries(
          [
            'licenseNumber',
            'ntn',
            'registrationNumber',
            'noticeBank',
            'noticeAccountTitle',
            'noticeAccount',
            'noticeIban',
            'printLogo',
            'printProjectName',
            'marlaSquareFeet',
          ].map((k) => [k, properties[k] ?? { type: 'string' }]),
        ),
        name: properties.name ?? { type: 'string', minLength: 2, maxLength: 200 },
        location: properties.location ?? { type: 'string', minLength: 2, maxLength: 300 },
        address: properties.address ?? { type: 'string', maxLength: 500 },
        phone: properties.phone ?? { type: 'string', maxLength: 30 },
        email: {
          type: 'string',
          pattern: emailPattern
            ? '^(?:$|' + emailPattern + ')$'
            : '^$|^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$',
          description: 'Leave empty if this project has no contact email.',
        },
      },
    },
  };
}

function projectRulesOperation(): Operation {
  const source = operation('patch', projectRoot + '/settings');
  return {
    ...source,
    body: {
      ...source.body,
      properties: {
        ...source.body?.properties,
        downPaymentPercent: {
          ...source.body?.properties?.downPaymentPercent,
          pattern: '^(?:(?:0|[1-9]\\d?)(?:\\.\\d{1,2})?|100(?:\\.0{1,2})?)$',
          description: 'Enter a percentage from 0 to 100.',
        },
      },
    },
  };
}

function SelectionNotice({ children }: { children: string }) {
  return <p className="settings-notice">{t(children)}</p>;
}

function ProjectDetails({ projectId }: { projectId: string }) {
  const [editing, setEditing] = useState(false);
  const canRead = can('projects.read');
  const project = useQuery({
    queryKey: ['project-settings', projectId],
    enabled: !!projectId && canRead,
    queryFn: () => api<Row>('/projects/' + projectId),
  });
  const data = project.data;
  const canEdit = canRead && can('projects.update');
  return (
    <section className="panel project-details-card" aria-labelledby="project-details-title">
      <header className="workspace-card-heading">
        <div>
          <span className="workspace-eyebrow">{String(data?.name ?? t('Selected project'))}</span>
          <h2 id="project-details-title">{t('Project details')}</h2>
          <p>{t('These details and branding apply only to the selected project.')}</p>
        </div>
        <span className="workspace-icon">
          <Building2 size={22} />
        </span>
      </header>
      {!projectId ? (
        <SelectionNotice>
          Choose a project from the project selector to manage its settings.
        </SelectionNotice>
      ) : !canRead ? (
        <SelectionNotice>You do not have permission to view project settings.</SelectionNotice>
      ) : project.isPending ? (
        <Skeleton rows={3} />
      ) : project.error ? (
        <ErrorState error={project.error} retry={() => void project.refetch()} />
      ) : data ? (
        <>
          <div className="settings-details-heading">
            <h3>{t('Contact details')}</h3>
            {canEdit && (
              <Button data-testid="settings-project-details-edit" onClick={() => setEditing(true)}>
                <Pencil size={15} />
                {t('Edit project details')}
              </Button>
            )}
          </div>
          <dl className="settings-project-details">
            {(
              [
                'name',
                'location',
                'address',
                'phone',
                'email',
                'licenseNumber',
                'ntn',
                'registrationNumber',
                'marlaSquareFeet',
              ] as const
            ).map((field) => (
              <div key={field}>
                <dt>
                  {t(
                    {
                      name: 'Project name',
                      location: 'Location',
                      address: 'Address',
                      phone: 'Phone',
                      email: 'Email',
                      licenseNumber: 'License number',
                      ntn: 'NTN',
                      registrationNumber: 'Registration number',
                      marlaSquareFeet: 'Square feet per marla',
                    }[field],
                  )}
                </dt>
                <dd>{String(data[field] || t('Not provided'))}</dd>
              </div>
            ))}
          </dl>
          {!canEdit && (
            <SelectionNotice>
              Project edit permission is required to change these details or branding.
            </SelectionNotice>
          )}
          <ProjectBranding
            projectId={projectId}
            name={String(data.name)}
            initialLogo={data.logoId ? String(data.logoId) : null}
            editable={canEdit}
          />
        </>
      ) : null}
      {editing && data && canEdit && !project.error && (
        <OperationDialog
          title={t('Edit project details: {name}', { name: data.name })}
          operation={projectDetailsOperation()}
          record={data}
          initial={Object.fromEntries(
            Object.keys(projectDetailsOperation().body!.properties!)
              .filter((field) => field in data)
              .map((field) => [field, data[field] ?? '']),
          )}
          onClose={() => setEditing(false)}
          onSuccess={(value) => {
            const saved = row(value);
            if (usePreferences.getState().projectId === projectId && saved.name)
              usePreferences
                .getState()
                .setProject(
                  projectId,
                  String(saved.name),
                  usePreferences.getState().currency,
                  usePreferences.getState().timezone,
                );
            void project.refetch();
          }}
        />
      )}
    </section>
  );
}

function ProjectSettings({ projectId }: { projectId: string }) {
  const [editing, setEditing] = useState(false);
  const canRead = can('projects.read');
  const project = useQuery({
    queryKey: ['project-settings', projectId],
    enabled: !!projectId && canRead,
    queryFn: () => api<Row>('/projects/' + projectId),
  });
  const canEdit = canRead && can('projects.update');
  return (
    <section className="panel project-settings-card" aria-labelledby="project-settings-title">
      <header className="workspace-card-heading">
        <div>
          <span className="workspace-eyebrow">
            {String(project.data?.name ?? t('Selected project'))}
          </span>
          <h2 id="project-settings-title">{t('Project settings')}</h2>
          <p>{t('These payment and clearance rules apply only to the selected project.')}</p>
        </div>
        <span className="workspace-icon">
          <SlidersHorizontal size={22} />
        </span>
      </header>
      {!projectId ? (
        <SelectionNotice>
          Choose a project from the project selector to manage its settings.
        </SelectionNotice>
      ) : !canRead ? (
        <SelectionNotice>You do not have permission to view project settings.</SelectionNotice>
      ) : project.isPending ? (
        <Skeleton rows={2} />
      ) : project.error ? (
        <ErrorState error={project.error} retry={() => void project.refetch()} />
      ) : project.data ? (
        <>
          <dl className="settings-rule-grid">
            <div>
              <dt>
                <Percent size={18} />
                {t('Minimum advance payment')}
              </dt>
              <dd>
                {String(project.data.downPaymentPercent)}
                <small>%</small>
              </dd>
              <p>
                {t(
                  'Required for installment bookings. Full-payment bookings have no down-payment requirement.',
                )}
              </p>
            </div>
            <div>
              <dt>
                <CalendarCheck size={18} />
                {t('Clearance certificate validity')}
              </dt>
              <dd>
                {String(project.data.ndcValidityDays)} <small>{t('days')}</small>
              </dd>
              <p>
                {t(
                  'The No Demand Certificate (NDC) remains valid for this many days after it is issued.',
                )}
              </p>
            </div>
          </dl>
          <footer className="settings-card-footer">
            <span className="muted">{t('Review these rules before creating new bookings.')}</span>
            {canEdit ? (
              <Button data-testid="settings-project-rules-edit" onClick={() => setEditing(true)}>
                <Pencil size={15} />
                {t('Edit project settings')}
              </Button>
            ) : (
              <p>
                {t('You can view these rules. Project edit permission is required to change them.')}
              </p>
            )}
          </footer>
        </>
      ) : null}
      {editing && project.data && canEdit && !project.error && (
        <OperationDialog
          title={t('Edit project settings: {name}', { name: project.data.name })}
          operation={projectRulesOperation()}
          record={project.data}
          onClose={() => setEditing(false)}
          onSuccess={() => void project.refetch()}
        />
      )}
    </section>
  );
}

export default function Settings() {
  useLocale();
  useAuth((state) => state.user);
  const projectId = usePreferences((state) => state.projectId);
  return (
    <>
      <PageHeading
        eyebrow="Administration"
        title="Settings"
        description="Manage details, branding and payment rules for the selected project."
      />
      {can('settings.manage') && (
        <section className="panel language-settings" aria-labelledby="settings-language-title">
          <div>
            <h2 id="settings-language-title">{t('System language')}</h2>
            <p>{t('Choose the language used throughout your workspace.')}</p>
          </div>
          <LanguageSelector />
        </section>
      )}
      <ProjectDetails key={'details:' + projectId} projectId={projectId} />
      {can('settings.manage') && <Numbering />}
      <ProjectSettings key={'rules:' + projectId} projectId={projectId} />
    </>
  );
}
