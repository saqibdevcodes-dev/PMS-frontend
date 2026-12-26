import { errorMessage } from '../../lib/error-messages';
import { t, useLocale } from '../../lib/i18n';
import { useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Download, FileText, Image, Pencil, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../../lib/api';
import { usePreferences } from '../../stores/preferences';
import { can } from '../../stores/auth';
import { asRows, type Page, type Row } from '../../lib/types';
import { date } from '../../lib/format';
import { saveFile } from '../../platform/adapter';
import { Button, PageHeading, ErrorState, EmptyState, Skeleton } from '../../components/ui';
import { DocumentUploadModal } from '../../components/DocumentUploadModal';
import { DocumentEditModal } from '../../components/DocumentEditModal';
import { ProjectRequired, Unauthorized } from '../resources/ResourcePage';
export default function Documents() {
  useLocale();
  const projectId = usePreferences((s) => s.projectId);
  const [params] = useSearchParams();
  const [page, setPage] = useState(1);
  const [uploading, setUploading] = useState(false);
  const [editing, setEditing] = useState<Row | null>(null);
  const customerId = params.get('customerId') ?? '';
  const bookingId = params.get('bookingId') ?? '';
  const suffix = new URLSearchParams({
    page: String(page),
    limit: '24',
    ...(params.get('customerId') ? { customerId: params.get('customerId')! } : {}),
    ...(params.get('bookingId') ? { bookingId: params.get('bookingId')! } : {}),
  });
  const query = useQuery({
    queryKey: ['documents', projectId, suffix.toString()],
    enabled: !!projectId && can('documents.read'),
    queryFn: ({ signal }) => api<Page>(`/projects/${projectId}/documents?${suffix}`, { signal }),
  });
  const download = useMutation({
    mutationFn: (r: Row) =>
      api<{ url: string }>(`/projects/${projectId}/documents/${r.id}/download`),
    onSuccess: (r) =>
      void saveFile(r.url, String(download.variables?.name ?? 'document.pdf')).catch((e: Error) =>
        toast.error(errorMessage(e)),
      ),
    onError: (e) => toast.error(errorMessage(e)),
  });
  const visibility = useMutation({
    mutationFn: (r: Row) =>
      api(`/projects/${projectId}/documents/${r.id}/portal-visibility`, {
        method: 'PATCH',
        body: {
          portalVisible: !r.portalVisible,
          allProjectCustomers: !r.customerId && !r.bookingId,
        },
      }),
    onSuccess: () => {
      toast.success(t('Customer sharing updated'));
      void query.refetch();
    },
    onError: (e: Error) => toast.error(errorMessage(e)),
  });
  const remove = useMutation({
    mutationFn: (r: Row) => api(`/projects/${projectId}/documents/${r.id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success(t('Document deleted'));
      void query.refetch();
    },
    onError: (e: Error) => toast.error(errorMessage(e)),
  });
  if (!can('documents.read')) return <Unauthorized />;
  if (!projectId) return <ProjectRequired />;
  return (
    <>
      <PageHeading
        eyebrow={t('Project records')}
        title={t('Document library')}
        description={t('Important paperwork, securely connected to the right records.')}
        actions={
          <>
            {can('documents.manage') && (
              <Button variant="secondary" asChild>
                <Link to="/notices">Notices & letter history</Link>
              </Button>
            )}
            <Button variant="secondary" asChild>
              <Link to="/document-templates" aria-label="Document templates">
                <FileText size={16} />
                {t('Templates')}
              </Link>
            </Button>
            {can('documents.manage') && (
              <Button
                onClick={() => {
                  setUploading(true);
                }}
              >
                <Upload size={16} />
                {t('Upload document')}
              </Button>
            )}
          </>
        }
      />
      <div className="document-notice">
        <span className="live-dot" />
        {t('Private files · Permission-checked downloads · Links expire in 120 seconds')}
      </div>
      {query.isError ? (
        <ErrorState error={query.error} retry={() => void query.refetch()} />
      ) : query.isLoading ? (
        <Skeleton rows={5} />
      ) : !asRows(query.data).length ? (
        <div className="panel">
          <EmptyState
            title={t('Keep your records close')}
            description={t(
              'Upload a booking form, identity document, or property record to start your library.',
            )}
          />
        </div>
      ) : (
        <div className="document-grid">
          {asRows(query.data).map((r) => (
            <div className="document-card" key={r.id}>
              <div
                className={'document-preview ' + (r.mime === 'application/pdf' ? 'pdf' : 'image')}
              >
                {r.mime === 'application/pdf' ? <FileText size={42} /> : <Image size={42} />}
                <span>{r.mime === 'application/pdf' ? t('PDF') : t('IMAGE')}</span>
              </div>
              <div className="document-info">
                <h3 title={String(r.name)}>{String(r.name)}</h3>
                <small>
                  {t(
                    r.portalVisible
                      ? r.allProjectCustomers
                        ? 'Shared with all project customers'
                        : 'Shared with selected customer'
                      : 'Staff only',
                  )}
                </small>
                {can('documents.manage') && (!r.customerId || can('customers.view_sensitive')) && (
                  <Button
                    variant="ghost"
                    size="small"
                    busy={visibility.isPending && visibility.variables?.id === r.id}
                    onClick={() => visibility.mutate(r)}
                  >
                    {r.portalVisible
                      ? t('Withdraw from customer portal')
                      : t(
                          !r.customerId && !r.bookingId
                            ? 'Share with all project customers'
                            : 'Share with customer portal',
                        )}
                  </Button>
                )}
                <p>
                  {(Number(r.size) / 1024).toFixed(0)} {t('KB')} <span>·</span> {date(r.createdAt)}
                </p>
                <Button
                  variant="secondary"
                  size="small"
                  busy={download.isPending && download.variables?.id === r.id}
                  onClick={() => download.mutate(r)}
                >
                  <Download size={14} />
                  {t('Secure download')}
                </Button>
                {can('documents.manage') && (!r.customerId || can('customers.view_sensitive')) && (
                  <div className="document-card-actions">
                    <Button variant="secondary" size="small" onClick={() => setEditing(r)}>
                      <Pencil size={14} /> {t('Edit document')}
                    </Button>
                    <Button
                      variant="danger"
                      size="small"
                      busy={remove.isPending && remove.variables?.id === r.id}
                      onClick={() => {
                        if (window.confirm(t('Are you sure you want to delete this document?')))
                          remove.mutate(r);
                      }}
                    >
                      <Trash2 size={14} /> {t('Delete document')}
                    </Button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
      {query.data && query.data.pagination.totalPages > 1 && (
        <div className="grid-pagination">
          <Button variant="secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>
            {t('Previous')}
          </Button>
          <span>
            {t('Page')} {page} {t('of')} {query.data.pagination.totalPages}
          </span>
          <Button
            variant="secondary"
            disabled={page === query.data.pagination.totalPages}
            onClick={() => setPage(page + 1)}
          >
            {t('Next')}
          </Button>
        </div>
      )}
      <DocumentUploadModal
        open={uploading}
        onOpenChange={setUploading}
        context="documents"
        customerId={customerId}
        bookingId={bookingId}
        onSuccess={() => void query.refetch()}
      />
      {editing && (
        <DocumentEditModal
          projectId={projectId}
          document={{ id: String(editing.id), name: String(editing.name) }}
          onClose={() => setEditing(null)}
          onSuccess={() => void query.refetch()}
        />
      )}
    </>
  );
}
