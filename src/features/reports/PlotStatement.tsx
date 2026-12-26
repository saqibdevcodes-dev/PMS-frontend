import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import Decimal from 'decimal.js';
import { useState } from 'react';
import { api } from '../../lib/api';
import { usePreferences } from '../../stores/preferences';
import { can } from '../../stores/auth';
import { asRows, row, type Row } from '../../lib/types';
import { t } from '../../lib/i18n';
import { humanize } from '../../lib/format';
import { Button, PageHeading, ErrorState, Skeleton } from '../../components/ui';
import { printSection } from '../../platform/adapter';
import { ProjectRequired, Unauthorized } from '../resources/ResourcePage';

export type Line = {
  date: string;
  description: string;
  reference: string;
  plot?: string;
  size?: string;
  rate?: string;
  installment?: string;
  down?: string;
  dr?: string;
  cr?: string;
  amount?: string;
};
const money = (v?: string) =>
  v === undefined ? '' : new Decimal(v).toFixed(2).replace(/\B(?=(\d{3})+\.)/g, ',');
export function areaInMarla(unit: Row, standard: unknown) {
  const value = new Decimal(String(unit.size ?? 0)),
    measurement = String(unit.measurementUnit);
  if (measurement === 'marla') return value;
  if (measurement === 'kanal') return value.times(20);
  const feet: Record<string, Decimal> = {
    'sq ft': new Decimal(1),
    'sq yd': new Decimal(9),
    acre: new Decimal(43560),
    'sq m': new Decimal(1).div('0.09290304'),
    hectare: new Decimal(10000).div('0.09290304'),
  };
  const factor = feet[measurement];
  return standard && factor ? value.times(factor).div(String(standard)) : undefined;
}
export function statementRows(data: Row, buyer: boolean, selected: string) {
  const project = row(data.project);
  const contracts = asRows(buyer ? data.bookings : data.purchases);
  const lines: Line[] = [];
  const day = (date: unknown) =>
    new Intl.DateTimeFormat('sv-SE', {
      timeZone: String(project.timezone || 'Asia/Karachi'),
    }).format(new Date(String(date)));
  for (const item of contracts) {
    if (selected && item.id !== selected) continue;
    const unit = row(item.unit),
      marla = areaInMarla(unit, project.marlaSquareFeet);
    const amount = String(buyer ? item.total : item.purchaseAmount),
      plot = String(unit.number ?? '');
    lines.push({
      date: buyer ? day(item.createdAt) : String(item.purchaseDate),
      description: buyer ? humanize(String(unit.type)) : String(item.title),
      reference: String(item.invoiceNumber ?? item.reference),
      plot,
      size: marla?.toDecimalPlaces(4).toString(),
      rate: marla?.gt(0) ? new Decimal(amount).div(marla).toFixed(2) : undefined,
      amount,
      down: buyer ? String(item.downPayment) : undefined,
      ...(buyer ? { dr: amount } : { cr: amount }),
    });
    if (buyer)
      for (const payment of asRows(item.payments)) {
        lines.push({
          date: day(payment.paidAt),
          description: humanize(String(payment.method)) + ' received',
          reference: String(row(payment.receipt).reference ?? ''),
          plot,
          installment: asRows(payment.allocations)
            .map((a) => row(a.installment).label)
            .join(', '),
          cr: String(payment.amount),
        });
      }
  }
  if (!buyer) {
    if (!selected)
      for (const expense of asRows(data.expenses))
        lines.push({
          date: day(expense.incurredAt),
          description: String(expense.category),
          reference: String(expense.reference),
          cr: String(expense.amount),
        });
    for (const payment of asRows(data.payments)) {
      if (payment.status !== 'POSTED') continue;
      const contract = contracts.find((c) => c.reference === row(payment.purchase).reference);
      if (selected && contract?.id !== selected) continue;
      lines.push({
        date: day(payment.paidAt),
        description: humanize(String(payment.method)) + ' paid',
        reference: String(payment.reference),
        plot: String(row(contract?.unit).number ?? ''),
        dr: String(payment.amount),
      });
    }
  }
  const totals = {
    dr: new Decimal(0),
    cr: new Decimal(0),
    amount: new Decimal(0),
    down: new Decimal(0),
  };
  const rows = lines
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        Number(!!b.amount) - Number(!!a.amount) ||
        a.reference.localeCompare(b.reference),
    )
    .map((line) => {
      for (const key of ['dr', 'cr', 'amount', 'down'] as const)
        totals[key] = totals[key].plus(line[key] ?? 0);
      return {
        ...line,
        balance: (buyer ? totals.dr.minus(totals.cr) : totals.cr.minus(totals.dr)).toFixed(2),
      };
    });
  return { rows, totals, contracts };
}
export default function PlotStatement() {
  const { party, id } = useParams();
  const projectId = usePreferences((s) => s.projectId);
  const buyer = party === 'customer';
  const allowed = buyer
    ? can('customers.read') && can('reports.read')
    : party === 'vendor' && can('finance.read');
  const query = useQuery({
    queryKey: ['plot-statement', projectId, party, id],
    enabled: !!projectId && allowed,
    queryFn: () =>
      api<Row>(
        '/projects/' +
          projectId +
          (buyer ? '/customers/' + id + '/plot-statement' : '/vendors/' + id + '/statement'),
      ),
  });
  const [filter, setFilter] = useState('');
  if (!allowed) return <Unauthorized />;
  if (!projectId) return <ProjectRequired />;
  if (query.error) return <ErrorState error={query.error} />;
  if (!query.data) return <Skeleton rows={6} />;
  const data = query.data,
    project = row(data.project),
    person = row(buyer ? data.customer : data.supplier);
  const chosen = asRows(buyer ? data.bookings : data.purchases).some((c) => c.id === filter)
    ? filter
    : '';
  const { rows, totals, contracts } = statementRows(data, buyer, chosen);
  const contract =
    contracts.find((c) => c.id === chosen) ?? (contracts.length === 1 ? contracts[0] : undefined);
  const title = buyer ? 'Customer / buyer statement' : t('Seller (purchase) statement');
  return (
    <div className="workflow-page">
      <PageHeading
        title={title}
        description={
          buyer
            ? 'Confirmed bookings and cleared receipts. Balance is debit less credit.'
            : 'Posted purchases and payments. Balance is credit less debit.'
        }
        actions={
          <Button onClick={() => void printSection('print-workflow')}>Print statement</Button>
        }
      />
      <label className="form-field">
        Property file
        <select value={chosen} onChange={(e) => setFilter(e.target.value)}>
          <option value="">All files</option>
          {contracts.map((c) => (
            <option key={c.id} value={c.id}>
              {String(c.reference)} · {String(row(c.unit).number ?? c.title)}
            </option>
          ))}
        </select>
      </label>
      <div className="statement-scroll">
        <article dir="ltr" className="workflow-paper plot-paper">
          <h2>{title}</h2>
          <dl>
            {Object.entries({
              'File no.': contract?.fileReference ?? contract?.reference ?? person.reference,
              Project: project.name,
              [buyer ? 'Buyer' : t('Seller (purchase)')]: person.name,
              Block: row(contract?.unit).block,
              Mobile: person.phone,
              Address: person.address,
              CNIC: person.identityLast4 ? '•••• ' + String(person.identityLast4) : undefined,
              Dealer: contract?.brokerName,
              'File status': contract?.status ?? (contract ? 'Posted' : undefined),
              Currency: project.currency,
            }).map(([label, value]) =>
              value ? (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{String(value)}</dd>
                </div>
              ) : null,
            )}
          </dl>
          <table>
            <thead>
              <tr>
                {[
                  'Date',
                  'Description',
                  'Invoice / receipt no.',
                  'Plot',
                  'Marla',
                  'Rate / marla',
                  'Amount',
                  'Installment',
                  'Down payment',
                  'Dr',
                  'Cr',
                  'Balance',
                ].map((label) => (
                  <th key={label}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={11}>Opening balance</td>
                <td>0.00</td>
              </tr>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td>{r.date}</td>
                  <td>{r.description}</td>
                  <td>{r.reference}</td>
                  <td>{r.plot}</td>
                  <td>{r.size}</td>
                  <td>{money(r.rate)}</td>
                  <td>{money(r.amount)}</td>
                  <td>{r.installment}</td>
                  <td>{money(r.down)}</td>
                  <td>{money(r.dr)}</td>
                  <td>{money(r.cr)}</td>
                  <td>{money(r.balance)}</td>
                </tr>
              ))}
              <tr>
                <th colSpan={6}>Grand total</th>
                <th>{money(totals.amount.toString())}</th>
                <th />
                <th>{buyer ? money(totals.down.toString()) : ''}</th>
                <th>{money(totals.dr.toString())}</th>
                <th>{money(totals.cr.toString())}</th>
                <th>{money(rows.at(-1)?.balance ?? '0')}</th>
              </tr>
            </tbody>
          </table>
          {!rows.length && <p>No posted transactions for this selection.</p>}
          {rows.some((r) => r.amount && !r.size) && (
            <p>Marla values need a recorded size and the project conversion rate.</p>
          )}
        </article>
      </div>
    </div>
  );
}
