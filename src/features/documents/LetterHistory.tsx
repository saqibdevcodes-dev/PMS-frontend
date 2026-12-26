import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, Search, Pencil, Trash2, Eye } from 'lucide-react';
import { toast } from 'sonner';
import { Button, ErrorState, Modal } from '../../components/ui';
import { confirmAction } from '../../components/ConfirmDialog';
import { confirmDiscard, useUnsavedChanges } from '../../hooks/use-unsaved';
import { api } from '../../lib/api';
import type { Page } from '../../lib/types';
import type { Archive } from './Notices';
import './letter-history.css';

const paths: Record<string, string> = {
  Transfer: '/forms/transfer',
  Allotment: '/forms/plot-allotment',
  Possession: '/forms/possession',
};
const kinds = [
  'Allotment',
  'Possession',
  'Transfer',
  'Reminder',
  'First notice',
  'Second notice',
  'Third notice',
  'Final notice',
  'Cancellation letter',
  'Surcharge waiver',
  'Template',
];

export function LetterHistory({
  projectId,
  onView,
  onRemoved,
}: {
  projectId: string;
  onView: (record: Archive) => void;
  onRemoved: (id: string) => void;
}) {
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('');
  const [editing, setEditing] = useState<Archive>();
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);
  const history = useQuery({
    queryKey: ['letter-history', projectId, page, query, kind],
    queryFn: ({ signal }) =>
      api<Page<Archive>>(
        `/projects/${projectId}/letters?` +
          new URLSearchParams({
            page: String(page),
            limit: '15',
            search: query,
            ...(kind ? { kind } : {}),
          }),
        { signal },
      ),
  });
  const remove = useMutation({
    mutationFn: (record: Archive) =>
      api(`/projects/${projectId}/letters/${record.id}`, {
        method: 'DELETE',
        body: { revision: record.revision },
      }),
    onSuccess: (_data, record) => {
      onRemoved(record.id);
      if (history.data?.items.length === 1 && page > 1) setPage(page - 1);
      void client.invalidateQueries({ queryKey: ['letter-history', projectId] });
      client.removeQueries({ queryKey: ['letter-record', projectId, record.id] });
      toast.success('Letter deleted');
    },
  });
  return (
    <section className="panel letter-archive" aria-label="Saved letters">
      <div className="letter-archive-heading">
        <div>
          <h2>Saved letters</h2>
          <p>Find, view and manage letters for this project.</p>
        </div>
        <span>{history.data?.pagination.total ?? 0} records</span>
      </div>
      <div className="letter-archive-filters">
        <label className="letter-search">
          <Search size={16} aria-hidden="true" />
          <input
            aria-label="Search saved letters"
            placeholder="Search reference, name, phone or property..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            maxLength={200}
          />
        </label>
        <select
          aria-label="Filter letter type"
          value={kind}
          onChange={(e) => {
            setKind(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All letter types</option>
          {kinds.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </select>
      </div>
      {history.error && <ErrorState error={history.error} retry={() => void history.refetch()} />}
      {remove.error && <ErrorState error={remove.error} />}
      {history.isPending && (
        <p role="status" className="letter-archive-empty">
          Loading letters...
        </p>
      )}
      {history.data?.items.length === 0 && (
        <p className="letter-archive-empty">
          {query || kind
            ? 'No letters match your search.'
            : 'No saved letters yet. Create a letter or notice to get started.'}
        </p>
      )}
      <div className="letter-archive-list">
        {history.data?.items.map((record) => {
          const values = record.content.values;
          const person =
            record.content.customer?.name ||
            values?.allottee ||
            values?.customerName ||
            values?.name ||
            values?.allotteeName ||
            values?.purchaserName;
          const path = paths[record.kind];
          return (
            <article className="letter-archive-row" key={record.id}>
              <span className="letter-archive-icon">
                <FileText size={18} />
              </span>
              <div className="letter-archive-info">
                <strong>{record.reference}</strong>
                <span>
                  {record.kind}
                  {person ? ` · ${person}` : ''}
                </span>
                <small>
                  {new Date(record.createdAt).toLocaleString()}{' '}
                  {record.revision > 1 ? ` · Edited (version ${record.revision})` : ''}
                </small>
              </div>
              <div className="letter-archive-actions">
                {path ? (
                  <Button asChild variant="secondary">
                    <Link to={path + '?letter=' + record.id}>
                      <Pencil size={14} />
                      Open form
                    </Link>
                  </Button>
                ) : (
                  <>
                    <Button variant="secondary" onClick={() => onView(record)}>
                      <Eye size={14} />
                      View
                    </Button>
                    <Button
                      variant="ghost"
                      aria-label={`Edit ${record.reference}`}
                      onClick={() => setEditing(record)}
                    >
                      <Pencil size={15} />
                    </Button>
                  </>
                )}
                <Button
                  variant="ghost"
                  aria-label={`Delete ${record.reference}`}
                  disabled={remove.isPending}
                  onClick={async () => {
                    if (
                      await confirmAction({
                        title: 'Delete letter?',
                        description: `${record.reference} will be removed from letter history. This does not change the booking, property or payments. An audit record is retained.`,
                        confirm: 'Delete letter',
                        cancel: 'Cancel',
                      })
                    )
                      remove.mutate(record);
                  }}
                >
                  <Trash2 size={15} />
                </Button>
              </div>
            </article>
          );
        })}
      </div>
      <div className="letter-archive-footer">
        <span>
          Page {page} of {Math.max(1, history.data?.pagination.totalPages ?? 1)}
        </span>
        <div>
          <Button
            variant="secondary"
            disabled={page === 1 || history.isFetching}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </Button>
          <Button
            variant="secondary"
            disabled={page >= (history.data?.pagination.totalPages ?? 1) || history.isFetching}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </div>
      </div>
      {editing && (
        <LetterTextEditor
          key={editing.id}
          record={editing}
          projectId={projectId}
          onClose={() => setEditing(undefined)}
          onSaved={() => {
            onRemoved(editing.id);
            setEditing(undefined);
          }}
        />
      )}
    </section>
  );
}

function LetterTextEditor({
  record,
  projectId,
  onClose,
  onSaved,
}: {
  record: Archive;
  projectId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const client = useQueryClient();
  const template = record.kind === 'Template';
  const initial: Record<string, string> = template
    ? { title: record.content.title ?? '', body: record.content.body ?? '' }
    : {
        subject: record.content.subject,
        message: record.content.message,
        note: record.content.note,
      };
  const [text, setText] = useState<Record<string, string>>(initial);
  const dirty = JSON.stringify(text) !== JSON.stringify(initial);
  useUnsavedChanges(dirty);
  const save = useMutation({
    mutationFn: () =>
      api(`/projects/${projectId}/letters/${record.id}`, {
        method: 'PATCH',
        body: { revision: record.revision, text },
      }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['letter-history', projectId] });
      client.removeQueries({ queryKey: ['letter-record', projectId, record.id] });
      toast.success('Letter updated');
      onSaved();
    },
  });
  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Edit ${record.reference}`}
      description="Changes update this saved letter. Booking and payment records stay the same."
      busy={save.isPending}
      beforeClose={() => !save.isPending && (!dirty || confirmDiscard())}
    >
      <form
        className="letter-text-editor"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        {Object.entries(text).map(([key, value]) => (
          <label className="form-field" key={key}>
            {
              (
                {
                  subject: 'Subject',
                  message: 'Letter text',
                  note: 'Notes',
                  title: 'Title',
                  body: 'Letter text',
                } as Record<string, string>
              )[key]
            }
            {key === 'subject' || key === 'title' ? (
              <input
                value={value}
                required
                maxLength={300}
                onChange={(e) => setText({ ...text, [key]: e.target.value })}
              />
            ) : (
              <textarea
                value={value}
                rows={key === 'note' ? 3 : 7}
                required={key !== 'note'}
                maxLength={key === 'note' ? 1500 : key === 'body' ? 20000 : 5000}
                onChange={(e) => setText({ ...text, [key]: e.target.value })}
              />
            )}
          </label>
        ))}
        {save.error && <ErrorState error={save.error} />}
        <div className="form-actions">
          <Button
            variant="secondary"
            type="button"
            disabled={save.isPending}
            onClick={async () => {
              if (!dirty || (await confirmDiscard())) onClose();
            }}
          >
            Cancel
          </Button>
          <Button disabled={!dirty || save.isPending}>Save changes</Button>
        </div>
      </form>
    </Modal>
  );
}
