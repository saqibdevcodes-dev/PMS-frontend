import Decimal from 'decimal.js';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '../../lib/api';
import { Button, ErrorState, PageHeading } from '../../components/ui';
import { RelationSelect } from '../../components/RelationSelect';
import { ProjectLogo } from '../../components/ProjectLogo';
import { can } from '../../stores/auth';
import { usePreferences } from '../../stores/preferences';
import { printSection } from '../../platform/adapter';
import { ProjectRequired, Unauthorized } from '../resources/ResourcePage';
import type { Page } from '../../lib/types';

const kinds = [
  'Reminder',
  'First notice',
  'Second notice',
  'Third notice',
  'Final notice',
  'Cancellation letter',
  'Surcharge waiver',
];
const paths: Record<string, string> = {
  Transfer: '/forms/transfer',
  Allotment: '/forms/plot-allotment',
  Possession: '/forms/possession',
};
type Notice = {
  project: {
    name: string;
    printLogo: boolean;
    printProjectName: boolean;
    logoId: string | null;
    address: string;
    phone: string;
    currency: string;
  };
  customer: {
    name: string;
    address: string;
    phone: string;
    communicationConsent: boolean;
    email: string;
  };
  date: string;
  subject: string;
  agreementDate?: string;
  message: string;
  bank: string[];
  note: string;
  closing: string;
  total: string;
  rows: { due: string; label: string; amount: string; status: string }[];
  title?: string;
  body?: string;
  prior: { reference: string; kind: string; createdAt: string }[];
  channel?: string;
};
type Archive = {
  id: string;
  kind: string;
  reference: string;
  createdAt: string;
  createdBy: string;
  content: Notice;
};
type Preview = { content: Notice; version: string };
function NoticePaper({ data: n, reference }: { data: Notice; reference: string }) {
  const p = n.project;
  const amount = (v: string) => new Decimal(v).toFixed(2).replace(/\B(?=(\d{3})+\.)/g, ',');
  return (
    <article className="workflow-paper notice-paper" dir="ltr">
      <header>
        {p.printLogo && p.logoId && (
          <ProjectLogo logoId={p.logoId} name={p.printProjectName ? p.name : ''} />
        )}
        {p.printProjectName && <h2>{p.name}</h2>}
      </header>
      <div className="letter-meta">
        <strong>Ref. {reference}</strong>
        <time>{n.date}</time>
      </div>
      <p>
        To
        <br />
        <strong>{n.customer.name}</strong>
        <br />
        {n.customer.address}
        <br />
        {n.customer.phone}
      </p>
      <h3>{n.subject}</h3>
      <p>Dear {n.customer.name},</p>
      <p>{n.message}</p>
      {n.agreementDate && n.rows.length > 0 && <p>Agreement dated {n.agreementDate}</p>}
      {n.rows.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>No.</th>
              <th>Installment</th>
              <th>Due date</th>
              <th>Status</th>
              <th>Outstanding ({p.currency})</th>
            </tr>
          </thead>
          <tbody>
            {n.rows.map((r, i) => (
              <tr key={i}>
                <td>{i + 1}</td>
                <td>{r.label}</td>
                <td>{r.due}</td>
                <td>{r.status}</td>
                <td>{amount(r.amount)}</td>
              </tr>
            ))}
            <tr>
              <th colSpan={4}>Total</th>
              <th>{amount(n.total)}</th>
            </tr>
          </tbody>
        </table>
      )}
      {n.bank.length > 0 && <p>{n.bank.join('\n')}</p>}
      {n.note && <p>{n.note}</p>}
      {n.rows.length > 0 && (
        <p>
          Please obtain an official receipt. If you have already paid, please share your receipt for
          reconciliation.
        </p>
      )}
      {n.prior.length > 0 && (
        <>
          <h4>Previous notices on file</h4>
          <table>
            <thead>
              <tr>
                <th>Notice</th>
                <th>Reference</th>
                <th>Recorded</th>
              </tr>
            </thead>
            <tbody>
              {n.prior.map((r) => (
                <tr key={r.reference}>
                  <td>{r.kind}</td>
                  <td>{r.reference}</td>
                  <td>{r.createdAt.slice(0, 10)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      <footer>
        <strong>{n.closing}</strong>
        {p.printProjectName && <div>{p.name}</div>}
        {[p.phone, p.address].filter(Boolean).join(' · ')}
      </footer>
    </article>
  );
}
export default function Notices() {
  const projectId = usePreferences((s) => s.projectId);
  if (!can('documents.manage')) return <Unauthorized />;
  if (!projectId) return <ProjectRequired />;
  return <Workspace key={projectId} projectId={projectId} />;
}
function Workspace({ projectId }: { projectId: string }) {
  const base = '/projects/' + projectId;
  const [page, setPage] = useState(1);
  const [kind, setKind] = useState(kinds[0]!);
  const [bookingId, setBooking] = useState('');
  const [agreementDate, setAgreement] = useState('');
  const [deadline, setDeadline] = useState('');
  const [note, setNote] = useState('');
  const [record, setRecord] = useState<Archive>();
  const [ref, setRef] = useState('');
  const [share, setShare] = useState('');
  const history = useQuery({
    queryKey: ['letter-history', projectId, page],
    queryFn: () => api<Page<Archive>>(base + '/letters?page=' + page + '&limit=15'),
  });
  const body = {
    kind,
    bookingId,
    agreementDate: agreementDate || undefined,
    deadline: deadline || undefined,
    note,
  };
  const preview = useMutation({
    mutationFn: () => api<Preview>(base + '/notices/preview', { method: 'POST', body }),
  });
  const content = record?.content ?? preview.data?.content;
  const issue = useMutation({
    mutationFn: (channel: string) =>
      api<{ reference: string; text: string }>(base + '/notices', {
        method: 'POST',
        body: { ...body, version: preview.data?.version, channel },
      }),
    onSuccess: async (result, channel) => {
      setRef(result.reference);
      setPage(1);
      void history.refetch();
      if (channel === 'EMAIL') toast.success('Notice saved and email queued');
      if (channel === 'WHATSAPP') {
        const phone = String(content?.customer.phone)
          .replace(/\D/g, '')
          .replace(/^00/, '')
          .replace(/^0/, '92')
          .replace(/^3(\d{9})$/, '923$1');
        setShare('https://wa.me/' + phone + '?text=' + encodeURIComponent(result.text));
      }
      if (channel === 'PRINT') {
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        await printSection('print-workflow');
      }
    },
  });
  const clear = () => {
    setRecord(undefined);
    preview.reset();
    issue.reset();
    setRef('');
    setShare('');
  };
  const busy = preview.isPending || issue.isPending;
  const contact = content?.customer;
  return (
    <div className="workflow-page">
      <PageHeading
        eyebrow="Documents"
        title="Notices & letter history"
        description="Review installments, prepare a notice or reopen a saved letter."
      />
      {can('bookings.read') && (
        <form
          className="panel workflow-panel"
          onSubmit={(e) => {
            e.preventDefault();
            clear();
            preview.mutate();
          }}
        >
          <fieldset disabled={busy} className="workflow-grid">
            <label className="form-field">
              Notice type
              <select
                value={kind}
                onChange={(e) => {
                  clear();
                  setKind(e.target.value);
                  setBooking('');
                  setNote('');
                  setAgreement('');
                  setDeadline('');
                }}
              >
                {kinds.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <div className="form-field">
              <label htmlFor="notice-booking">Booking</label>
              <RelationSelect
                key={kind}
                id="notice-booking"
                name="bookingId"
                statusFilter={kind === 'Cancellation letter' ? 'CANCELLED' : 'CONFIRMED'}
                value={bookingId}
                onChange={(v) => {
                  clear();
                  setBooking(v);
                  setAgreement('');
                  setNote('');
                  setDeadline('');
                }}
              />
            </div>
            <label className="form-field">
              Agreement date
              <input
                type="date"
                value={agreementDate}
                onChange={(e) => {
                  clear();
                  setAgreement(e.target.value);
                }}
              />
            </label>
            {kind !== 'Cancellation letter' && kind !== 'Reminder' && (
              <label className="form-field">
                Payment deadline
                <input
                  type="date"
                  value={deadline}
                  onChange={(e) => {
                    clear();
                    setDeadline(e.target.value);
                  }}
                />
              </label>
            )}
            <label className="form-field workflow-wide">
              {kind === 'Surcharge waiver' ? 'Approved waiver terms' : 'Additional message'}
              <textarea
                rows={2}
                maxLength={1500}
                required={kind === 'Surcharge waiver'}
                value={note}
                onChange={(e) => {
                  clear();
                  setNote(e.target.value);
                }}
              />
            </label>
            <Button type="submit" disabled={!bookingId || busy}>
              Preview notice
            </Button>
          </fieldset>
        </form>
      )}
      {(preview.error || issue.error) && <ErrorState error={preview.error || issue.error} />}
      {content && (
        <>
          <div className="workflow-actions">
            {record || ref ? (
              <Button onClick={() => void printSection('print-workflow')}>
                Print saved notice
              </Button>
            ) : (
              <>
                <Button disabled={busy} onClick={() => issue.mutate('PRINT')}>
                  Save and print
                </Button>
                <Button
                  variant="secondary"
                  disabled={busy || !contact?.communicationConsent || !contact.email}
                  onClick={() => {
                    if (window.confirm('Queue this notice for ' + contact?.email + '?'))
                      issue.mutate('EMAIL');
                  }}
                >
                  Save and email
                </Button>
                <Button
                  variant="secondary"
                  disabled={busy || !contact?.communicationConsent || !contact.phone}
                  onClick={() => issue.mutate('WHATSAPP')}
                >
                  Prepare WhatsApp
                </Button>
                {!contact?.communicationConsent && (
                  <small>Customer consent is required for messaging.</small>
                )}
              </>
            )}
            {share && (
              <a href={share} target="_blank" rel="noreferrer">
                Open WhatsApp to review and send
              </a>
            )}
          </div>
          <NoticePaper data={content} reference={record?.reference || ref || 'Preview'} />
        </>
      )}
      <section className="panel workflow-panel">
        <h2>Saved letters</h2>
        {history.error && <ErrorState error={history.error} />}
        {history.data?.items.length === 0 && <p>No letters saved in this project.</p>}
        {history.data?.items.map((item) => (
          <div className="letter-history" key={item.id}>
            <span>
              <strong>
                {item.reference} · {item.kind}
              </strong>
              <br />
              {item.content.customer?.name} {new Date(item.createdAt).toLocaleString()}{' '}
              {item.content.channel === 'EMAIL'
                ? ' · Email requested'
                : item.content.channel === 'WHATSAPP'
                  ? ' · WhatsApp prepared'
                  : ''}
            </span>
            {item.kind === 'Template' ? (
              <details>
                <summary>{item.content.title}</summary>
                <p style={{ whiteSpace: 'pre-wrap' }}>{item.content.body}</p>
              </details>
            ) : paths[item.kind] ? (
              <Button asChild variant="secondary">
                <Link to={paths[item.kind]!} state={{ saved: item.content, projectId }}>
                  Open form
                </Link>
              </Button>
            ) : (
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  clear();
                  setRecord(item);
                  document.querySelector('.workflow-page')?.scrollIntoView();
                }}
              >
                View notice
              </Button>
            )}
          </div>
        ))}
        <div className="workflow-actions">
          <Button variant="ghost" disabled={page === 1} onClick={() => setPage(page - 1)}>
            Previous
          </Button>
          <span>Page {page}</span>
          <Button
            variant="ghost"
            disabled={page >= (history.data?.pagination.totalPages ?? 1)}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </div>
      </section>
    </div>
  );
}
