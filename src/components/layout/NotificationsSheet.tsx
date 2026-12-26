import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Bell, Check, CheckCheck } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../../lib/api';
import { queryClient } from '../../lib/query';
import { errorMessage } from '../../lib/error-messages';
import { date } from '../../lib/format';
import { t, useLocale } from '../../lib/i18n';
import { asRows, type Page } from '../../lib/types';
import { Button, EmptyState, ErrorState, SheetActions, SideSheet, Skeleton } from '../ui';
import './notifications-sheet.css';

export function NotificationsSheet({ onClose }: { onClose: () => void }) {
  useLocale();
  const [page, setPage] = useState(1);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const query = useQuery({
    queryKey: page === 1 ? ['notifications'] : ['notifications', page],
    queryFn: ({ signal }) => api<Page>('/notifications?page=' + page + '&limit=25', { signal }),
    refetchInterval: 60000,
  });
  const mark = useMutation({
    mutationFn: (id: string) => api('/notifications/' + id + '/read', { method: 'POST', body: {} }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['notifications'] }),
    onError: (error) => toast.error(errorMessage(error)),
  });
  return (
    <SideSheet
      open
      className="notifications-sheet"
      onOpenChange={(open) => !open && onClose()}
      title={t('Notifications')}
      description={t('Updates from your team and your project workflows.')}
      scrollKey={page}
    >
      <div className="notification-inbox">
        {query.isLoading ? (
          <Skeleton rows={5} />
        ) : query.isError ? (
          <ErrorState error={query.error} retry={() => void query.refetch()} />
        ) : asRows(query.data).length ? (
          <ol className="notification-tiles" aria-label={t('Notifications')}>
            {asRows(query.data).map((notice) => (
              <li
                key={notice.id}
                className={'notification-tile' + (notice.readAt ? '' : ' is-unread')}
              >
                <span className="notification-tile-icon" aria-hidden="true">
                  {notice.readAt ? <CheckCheck size={16} /> : <Bell size={16} />}
                </span>
                <div className="notification-tile-body">
                  <header>
                    <h3 title={String(notice.title)}>{String(notice.title)}</h3>
                    <time dateTime={String(notice.createdAt)}>{date(notice.createdAt)}</time>
                    {!notice.readAt && (
                      <span className="notification-unread-dot" aria-label={t('Unread')} />
                    )}
                  </header>
                  <button
                    type="button"
                    className="notification-preview"
                    aria-expanded={expandedId === notice.id}
                    title={t('View details')}
                    onClick={() =>
                      setExpandedId(expandedId === notice.id ? null : String(notice.id))
                    }
                  >
                    {String(notice.body)}
                  </button>
                </div>
                {!notice.readAt && (
                  <Button
                    size="icon"
                    variant="ghost"
                    className="notification-mark-read"
                    aria-label={t('Mark read') + ': ' + String(notice.title)}
                    title={t('Mark read')}
                    busy={mark.isPending && mark.variables === notice.id}
                    disabled={mark.isPending}
                    onClick={() => mark.mutate(String(notice.id))}
                  >
                    <Check size={15} />
                  </Button>
                )}
              </li>
            ))}
          </ol>
        ) : (
          <EmptyState
            title={t("You're all caught up")}
            description={t('Your notifications will appear here as your team works.')}
          />
        )}
      </div>
      {query.data && query.data.pagination.totalPages > 1 && (
        <SheetActions>
          <Button
            size="small"
            variant="secondary"
            disabled={page === 1 || query.isFetching}
            onClick={() => setPage(page - 1)}
          >
            {t('Previous')}
          </Button>
          <span className="notification-page-number">
            {t('Page')} {page} / {query.data.pagination.totalPages}
          </span>
          <Button
            variant="secondary"
            disabled={page >= query.data.pagination.totalPages || query.isFetching}
            onClick={() => setPage(page + 1)}
          >
            {t('Next')}
          </Button>
        </SheetActions>
      )}
    </SideSheet>
  );
}
