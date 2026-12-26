import { formatLandArea } from '../lib/land-area';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { t, useLocale } from '../lib/i18n';
import { can } from '../stores/auth';
import { usePreferences } from '../stores/preferences';
import './plot-capacity-notice.css';

export type PlotCapacity = {
  configured: boolean;
  plannedPlotCount: number | null;
  plannedPlotArea: string | null;
  plotAreaUnit: string | null;
  usedPlotCount: number;
  usedPlotArea: string | null;
  remainingPlotCount: number | null;
  remainingPlotArea: string | null;
  unmatchedPlotCount: number;
  needsReview?: boolean;
  landUse?: {
    configured: boolean;
    netPlotArea: string | null;
    allocatedArea: string | null;
    remainingAvailableArea: string | null;
  };
};

export function PlotCapacityNotice({ projectId: explicitProjectId }: { projectId?: string } = {}) {
  useLocale();
  const selectedProjectId = usePreferences((state) => state.projectId);
  const projectId = explicitProjectId ?? selectedProjectId;
  const capacity = useQuery({
    queryKey: ['plot-capacity', projectId],
    enabled: Boolean(projectId && can('projects.read')),
    refetchOnMount: 'always',
    queryFn: ({ signal }) => api<PlotCapacity>(`/projects/${projectId}/plot-capacity`, { signal }),
  });
  if (!projectId || !can('projects.read') || !capacity.data) return null;
  const plan = capacity.data;
  if (!plan.configured)
    return (
      <div className="plot-capacity-notice">
        <strong>{t('Project plot capacity')}</strong>
        <p>
          {t(
            'Set the planned plot count and total plot area in project details to track what remains.',
          )}
        </p>
      </div>
    );
  return (
    <section className="plot-capacity-notice" aria-label={t('Project plot capacity')}>
      <strong>{t('Project plot capacity')}</strong>
      <div className="plot-capacity-values">
        {plan.plannedPlotCount !== null && (
          <div>
            <span>{t('Plots left')}</span>
            <b>{plan.remainingPlotCount}</b>
            <small>{t('of {0} planned', { '0': plan.plannedPlotCount })}</small>
          </div>
        )}
        {plan.landUse?.configured && (
          <>
            <div>
              <span>{t('Net saleable area')}</span>
              <b>{formatLandArea(plan.landUse.netPlotArea, plan.plotAreaUnit)}</b>
            </div>
            <div>
              <span>{t('Allocated area')}</span>
              <b>{formatLandArea(plan.landUse.allocatedArea, plan.plotAreaUnit)}</b>
            </div>
            <div>
              <span>{t('Remaining available area')}</span>
              <b>{formatLandArea(plan.landUse.remainingAvailableArea, plan.plotAreaUnit)}</b>
            </div>
          </>
        )}
        {plan.plannedPlotArea !== null && (
          <div>
            <span>{t('Area left within the plot limit')}</span>
            <b>{formatLandArea(plan.remainingPlotArea, plan.plotAreaUnit)}</b>
            <small>
              {t('of {0} {1} planned', { '0': plan.plannedPlotArea, '1': plan.plotAreaUnit ?? '' })}
            </small>
          </div>
        )}
      </div>
      {plan.unmatchedPlotCount > 0 && (
        <p>
          {t(
            '{0} existing plots use another area unit or have no measured area. You can save project changes after reviewing their measurements. Set the Marla standard where needed.',
            { '0': plan.unmatchedPlotCount },
          )}
        </p>
      )}
      {plan.needsReview && !plan.unmatchedPlotCount && (
        <p role="status">
          {t(
            'Review existing land and plot measurements. Some areas cannot be reconciled with the project totals.',
          )}
        </p>
      )}
    </section>
  );
}
