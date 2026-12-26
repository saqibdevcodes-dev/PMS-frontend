import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { can } from '../../stores/auth';
import { Button, ErrorState } from '../../components/ui';
import { DocumentUploadModal } from '../../components/DocumentUploadModal';
import { toast } from 'sonner';
type Nominee = {
  id: string;
  name: string;
  relationship?: string | null;
  phone?: string | null;
  address?: string | null;
};
export function Nominees({
  projectId,
  customerId,
  items,
  files,
}: {
  projectId: string;
  customerId: string;
  items: Nominee[];
  files: Record<string, unknown>[];
}) {
  const client = useQueryClient();
  const [editing, setEditing] = useState<Nominee>();
  const [upload, setUpload] = useState<Nominee>();
  const allowed = can('customers.update');
  const save = useMutation({
    mutationFn: ({
      method,
      id,
      body,
    }: {
      method: string;
      id: string;
      body?: Record<string, string>;
    }) =>
      api(
        '/projects/' + projectId + '/customers/' + customerId + '/nominees' + (id ? '/' + id : ''),
        { method, body },
      ),
    onSuccess: () => {
      setEditing(undefined);
      void client.invalidateQueries({ queryKey: ['customer-detail', projectId, customerId] });
      toast.success('Nominees updated');
    },
  });
  return (
    <>
      {items.map((n) => (
        <div className="nominee-row" key={n.id}>
          <div>
            <strong>{n.name}</strong>
            <p>{[n.relationship, n.phone, n.address].filter(Boolean).join(' · ')}</p>
            {files
              .filter((f) => f.nomineeId === n.id)
              .map((f) => String(f.name))
              .join(', ')}
          </div>
          {allowed && (
            <div className="workflow-actions">
              <Button
                variant="secondary"
                disabled={save.isPending}
                onClick={() => {
                  save.reset();
                  setEditing(n);
                }}
              >
                Edit
              </Button>
              {can('documents.manage') && can('customers.view_sensitive') && (
                <Button variant="secondary" onClick={() => setUpload(n)}>
                  Upload ID or document
                </Button>
              )}
              <Button
                variant="ghost"
                disabled={save.isPending}
                onClick={() => {
                  if (window.confirm('Remove ' + n.name + ' as nominee?'))
                    save.mutate({ method: 'DELETE', id: n.id });
                }}
              >
                Delete
              </Button>
            </div>
          )}
        </div>
      ))}
      {!items.length && <p>No nominees recorded.</p>}
      {allowed && !editing && (
        <Button
          onClick={() => {
            save.reset();
            setEditing({ id: '', name: '' });
          }}
        >
          Add nominee
        </Button>
      )}
      {editing && (
        <form
          className="workflow-grid"
          key={editing.id}
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            const body = Object.fromEntries(
              ['name', 'relationship', 'phone', 'address'].map((k) => [
                k,
                String(form.get(k) ?? '').trim(),
              ]),
            );
            save.mutate({ method: editing.id ? 'PATCH' : 'POST', id: editing.id, body });
          }}
        >
          {(['name', 'relationship', 'phone', 'address'] as const).map((k) => (
            <label className="form-field" key={k}>
              {k[0]!.toUpperCase() + k.slice(1)}
              {['name', 'relationship'].includes(k) ? ' *' : ''}
              <input
                name={k}
                defaultValue={editing[k] ?? ''}
                required={['name', 'relationship'].includes(k)}
                minLength={k === 'name' ? 2 : undefined}
                maxLength={{ name: 200, relationship: 100, phone: 30, address: 500 }[k]}
              />
            </label>
          ))}
          <div className="workflow-actions">
            <Button type="submit" disabled={save.isPending}>
              Save nominee
            </Button>
            <Button type="button" variant="ghost" onClick={() => setEditing(undefined)}>
              Cancel
            </Button>
          </div>
        </form>
      )}
      {save.error && <ErrorState error={save.error} />}
      {upload && (
        <DocumentUploadModal
          open
          title={'Private documents · ' + upload.name}
          context="customer"
          customerId={customerId}
          nomineeId={upload.id}
          onOpenChange={(open) => {
            if (!open) setUpload(undefined);
          }}
          onSuccess={() => {
            void client.invalidateQueries({
              queryKey: ['customer-documents', projectId, customerId],
            });
            setUpload(undefined);
          }}
        />
      )}
    </>
  );
}
