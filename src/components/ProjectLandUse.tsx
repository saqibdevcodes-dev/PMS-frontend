import { formatLandArea } from '../lib/land-area';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { operation, projectRoot } from '../lib/contract';
import { OperationDialog } from './OperationDialog';
import { api } from '../lib/api';
import { t } from '../lib/i18n';
import { can } from '../stores/auth';
import { asRows, row, type Row } from '../lib/types';
import { Button, ErrorState } from './ui';
import './plot-capacity-notice.css';

export function ProjectLandUse({ projectId }: { projectId: string }) {
  const [editing, setEditing] = useState(false);
  const project = useQuery({
    queryKey: ['project-detail', projectId],
    enabled: Boolean(projectId && can('projects.read')),
    queryFn: ({ signal }) => api<Row>(`/projects/${projectId}`, { signal }),
  });
  if (!can('projects.read')) return null;
  if (project.isError)
    return <ErrorState error={project.error} retry={() => void project.refetch()} />;
  const land = row(project.data?.landUse);
  const unit = String(land.areaUnit ?? '');
  const edit = operation('patch', projectRoot);
  const fields = [
    'purchasedArea',
    'marlaSquareFeet',
    'nonPlotAreas',
    'plannedPlotCount',
    'plannedPlotArea',
    'plotAreaUnit',
  ];
  const landOperation = {
    ...edit,
    body: {
      ...edit.body,
      properties: Object.fromEntries(
        Object.entries(edit.body?.properties ?? {}).filter(([key]) => fields.includes(key)),
      ),
      required: [],
    },
  };
  return (
    <>
      <section className="plot-capacity-notice" aria-label={t('Project land use')}>
        <strong>{t('Project land use')}</strong>
        <p>
          {t(
            'Parks, roads and shared facilities are non-plot land, recorded separately from saleable plots.',
          )}
        </p>
        {can('projects.update') && (
          <div>
            <Button
              variant="secondary"
              size="small"
              disabled={!project.data}
              onClick={() => setEditing(true)}
            >
              {t('Configure land & wastage')}
            </Button>
          </div>
        )}
        {Boolean(land.needsReview) && (
          <p role="status">
            {t(
              'Review existing land and plot measurements. Some areas cannot be reconciled with the project totals.',
            )}
          </p>
        )}
        {!land.configured && (
          <p>
            {t(
              'Enter purchased land and allocate parks, roads or other non-plot areas to see the totals here.',
            )}
          </p>
        )}
        {Boolean(land.configured) && (
          <>
            <div className="plot-capacity-values">
              {[
                ['Total project area', land.purchasedArea],
                ['Total wastage', land.nonPlotArea],
                ['Wastage (%)', land.wastagePercentage],
                ['Net saleable area', land.netPlotArea],
                ['Allocated area', land.allocatedArea],
                ['Remaining available area', land.remainingAvailableArea],
              ].map(([label, value]) => (
                <div key={String(label)}>
                  <span>{t(String(label))}</span>
                  <b>
                    {label === 'Wastage (%)' && value != null
                      ? String(value) + '%'
                      : formatLandArea(value, unit)}
                  </b>
                </div>
              ))}
            </div>
            {asRows(land.allocations).length > 0 && (
              <ul>
                {asRows(land.allocations).map((allocation, index) => (
                  <li key={index}>
                    {String(allocation.name)}:{' '}
                    {formatLandArea(allocation.area, allocation.unit ?? unit)}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>
      {editing && project.data && (
        <OperationDialog
          operation={landOperation}
          title={t('Configure land & wastage')}
          record={project.data}
          onClose={() => setEditing(false)}
          onSuccess={() => void project.refetch()}
        />
      )}
    </>
  );
}
