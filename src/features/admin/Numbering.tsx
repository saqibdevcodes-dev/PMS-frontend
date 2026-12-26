import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '../../lib/api';
import { Button, ErrorState } from '../../components/ui';
const labels = {
  CUS: 'Customer',
  BKG: 'Booking',
  INV: 'Sales invoice',
  RCT: 'Receipt',
  PUR: 'Purchase',
};
type Rule = { series: keyof typeof labels; next: number; displayPrefix: string; digits: number };
export function Numbering() {
  const [open, setOpen] = useState(false);
  const list = useQuery({
    enabled: open,
    queryKey: ['numbering'],
    queryFn: () => api<Rule[]>('/numbering'),
  });
  const save = useMutation({
    mutationFn: (body: Rule) => api('/numbering', { method: 'PATCH', body }),
    onSuccess: () => {
      toast.success('Numbering saved');
      void list.refetch();
    },
  });
  return (
    <section className="panel workflow-panel">
      <h2>Reference numbers</h2>
      <Button variant="secondary" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? 'Close' : 'Configure numbering'}
      </Button>
      {open && (
        <>
          <p>
            Applies to new records across all projects. Existing references stay unchanged. The next
            number can only move forward.
          </p>
          {list.data?.map((r) => (
            <form
              className="number-rule"
              key={JSON.stringify(r)}
              onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                save.mutate({
                  series: r.series,
                  displayPrefix: String(data.get('prefix')),
                  digits: Number(data.get('digits')),
                  next: Number(data.get('next')),
                });
              }}
            >
              <div>
                <strong>{labels[r.series]}</strong>
                <div>
                  {r.displayPrefix}-{String(r.next).padStart(r.digits, '0')}
                </div>
              </div>
              <label className="form-field">
                Prefix
                <input required name="prefix" maxLength={16} defaultValue={r.displayPrefix} />
              </label>
              <label className="form-field">
                Digits
                <input
                  required
                  name="digits"
                  type="number"
                  min={1}
                  max={12}
                  defaultValue={r.digits}
                />
              </label>
              <label className="form-field">
                Next number
                <input required name="next" type="number" min={r.next} defaultValue={r.next} />
              </label>
              <Button type="submit" variant="secondary" disabled={save.isPending}>
                Save
              </Button>
            </form>
          ))}
          {(save.error || list.error) && <ErrorState error={save.error || list.error} />}
        </>
      )}
    </section>
  );
}
