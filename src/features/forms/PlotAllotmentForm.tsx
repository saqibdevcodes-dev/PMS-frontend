import { useLetterRecord, useSaveLetter, type SavedLetter } from '../documents/use-letter-record';
import { useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Printer } from 'lucide-react';
import { toast } from 'sonner';
import { ProjectLogo, useProjectBranding } from '../../components/ProjectLogo';
import { Button, ErrorState, PageHeading } from '../../components/ui';
import { ProjectRequired, Unauthorized } from '../resources/ResourcePage';
import { usePreferences } from '../../stores/preferences';
import { can } from '../../stores/auth';
import { useUnsavedChanges } from '../../hooks/use-unsaved';
import { printSection } from '../../platform/adapter';
import { errorMessage } from '../../lib/error-messages';
import { t, useLocale } from '../../lib/i18n';
import './plot-allotment-form.css';

function Entry({
  label,
  value,
  onChange,
  limit = 80,
  multiline = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  limit?: number;
  multiline?: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    if (ref.current) {
      ref.current.style.height = '0px';
      ref.current.style.height = `${ref.current.scrollHeight}px`;
    }
  }, [value]);
  return (
    <span className="allotment-entry">
      {multiline ? (
        <textarea
          ref={ref}
          rows={1}
          aria-label={label}
          placeholder={label}
          value={value}
          maxLength={limit}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <input
          aria-label={label}
          placeholder={label}
          value={value}
          maxLength={limit}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      <span className="allotment-print-value">{value || '\u00a0'}</span>
    </span>
  );
}

export default function PlotAllotmentForm() {
  useLocale();
  const projectId = usePreferences((state) => state.projectId);
  const letter = useLetterRecord(projectId);
  if (letter.requested && letter.isPending) return <p role="status">Loading letter...</p>;
  if (letter.requested && letter.error)
    return <ErrorState error={letter.error} retry={() => void letter.refetch()} />;
  return (
    <AllotmentEditor
      key={projectId + (letter.data?.id ?? '')}
      projectId={projectId}
      initial={letter.data}
    />
  );
}

function AllotmentEditor({ projectId, initial }: { projectId: string; initial?: SavedLetter }) {
  const permitted = can('bookings.read') || can('documents.manage');
  const saved = initial?.content;
  const saveLetter = useSaveLetter(projectId, 'Allotment', initial);
  const project = useProjectBranding(projectId, permitted);
  const [values, setValues] = useState<Record<string, string>>(
    saved?.values ?? {
      date: new Date().toLocaleDateString('en-GB'),
      verifiedDesignation: 'Sales Officer',
      approvedDesignation: 'Project Director',
    },
  );
  const [dirty, setDirty] = useState(false);
  const [printing, setPrinting] = useState(false);
  useUnsavedChanges(dirty);
  if (!permitted) return <Unauthorized />;
  if (!projectId) return <ProjectRequired />;
  const name = project.data?.printProjectName === false ? '' : (project.data?.name ?? '');
  const showLogo = project.data?.printLogo !== false && !!project.data?.logoId;
  const field = (key: string, label: string, multiline = false, limit = 80) => (
    <Entry
      label={label}
      value={values[key] ?? ''}
      multiline={multiline}
      limit={limit}
      onChange={(value) => {
        setValues((old) => ({ ...old, [key]: value }));
        setDirty(true);
      }}
    />
  );
  const repeated = (key: string) => (
    <span className="allotment-repeated">{values[key] || '\u00a0'}</span>
  );
  const print = async (shouldPrint = true) => {
    if (!project.data || project.isFetching || printing) return;
    setPrinting(true);
    try {
      await saveLetter({ values });
      toast.success(shouldPrint ? 'Letter ready to print' : 'Letter saved');
      setDirty(false);
      if (shouldPrint) await printSection('print-allotment-active');
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setPrinting(false);
    }
  };
  return (
    <div className="allotment-form-page">
      <style media="print">{'@page { size: A4 portrait; margin: 0; }'}</style>
      <PageHeading
        title={t('Plot allotment letter')}
        description={t('Fill the highlighted fields, then print the allotment letter.')}
        actions={
          <>
            <Button variant="secondary" asChild>
              <Link to="/dashboard">
                <ArrowLeft size={15} />
                {t('Dashboard')}
              </Link>
            </Button>
            <Button
              variant="secondary"
              onClick={() => void print(false)}
              disabled={!project.data || project.isFetching || printing}
            >
              {t(initial ? 'Save changes' : 'Save letter')}
            </Button>
            <Button
              disabled={!project.data || project.isFetching || printing}
              onClick={() => void print()}
            >
              <Printer size={15} />
              {t('Save and print')}
            </Button>
          </>
        }
      />
      <p className="document-notice">
        {t(
          'Save and print stores a copy in letter history. This letter does not create an allotment or change financial records. Unsaved entries are cleared when you leave this page.',
        )}
      </p>
      {project.isError && <ErrorState error={project.error} retry={() => void project.refetch()} />}
      <div className="allotment-scroll">
        <div className="allotment-document" dir="ltr" aria-label="Plot allotment letter pages">
          <section className="allotment-paper" aria-label="Allotment details page">
            <div className="allotment-logo">
              {showLogo && (
                <ProjectLogo
                  projectId={projectId}
                  logoId={project.data?.logoId ?? null}
                  name={name}
                />
              )}
            </div>
            <header>
              <h2>{name}</h2>
              <h1>Plot Allotment Letter</h1>
            </header>
            <div className="allotment-reference">
              <label>
                <b>Ref No:</b> {field('reference', 'Reference number')}
              </label>
              <label>
                <b>Date:</b> {field('date', 'Letter date', false, 30)}
              </label>
              <label>
                <b>Booking date:</b> {field('bookingDate', 'Booking date', false, 30)}
              </label>
            </div>
            <div className="allotment-addressee">
              <b>To,</b>
              <label>
                <b>Applicant’s Full Name</b>
                {field('allottee', 'Applicant full name')}
              </label>
              <label>
                <span>S/o D/o W/o</span>
                {field('relative', 'Father or spouse name')}
              </label>
              <label>
                <b>Postal Address</b>
                {field('address', 'Postal address', true, 180)}
              </label>
              <label>
                <b>CNIC No:</b>
                {field('cnic', 'Applicant CNIC', false, 25)}
              </label>
              <label>
                <b>
                  <i>Contact No:</i>
                </b>
                {field('phone', 'Applicant contact number', false, 30)}
              </label>
            </div>
            <p className="allotment-subject">
              <b>Subject: CONFIRMATION OF PLOT ALLOTMENT{name ? ' – ' + name : ''}</b>
            </p>
            <p>Dear Sir/Madam,</p>
            <p className="allotment-intro">
              We are pleased to inform you that your application for the allotment of a
              residential/commercial plot in <b>{name || 'the project'}</b> has been successfully
              processed and approved. On behalf of the management of {name || 'the project'}, we
              extend our warmest congratulations and welcome you as a valued member of our
              community.
            </p>
            <h2 className="allotment-section-title">ALLOTMENT DETAILS</h2>
            <table className="allotment-details">
              <thead>
                <tr>
                  <td>Particulars</td>
                  <td>Details</td>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th>Allottee Name</th>
                  <td>
                    <b>{repeated('allottee')}</b>
                  </td>
                </tr>
                <tr>
                  <th>CNIC Number</th>
                  <td>
                    <b>{repeated('cnic')}</b>
                  </td>
                </tr>
                <tr>
                  <th>Plot Category</th>
                  <td>{field('category', 'Plot category')}</td>
                </tr>
                <tr>
                  <th>Plot Number</th>
                  <td>{field('plot', 'Plot number')}</td>
                </tr>
                <tr>
                  <th>Block/Sector</th>
                  <td>{field('block', 'Block or sector')}</td>
                </tr>
                <tr>
                  <th>Plot Size</th>
                  <td>{field('size', 'Plot size and unit')}</td>
                </tr>
                <tr>
                  <th>Total Land Area</th>
                  <td>{field('area', 'Total land area and dimensions')}</td>
                </tr>
                <tr>
                  <th>Total Plot Price</th>
                  <td>{field('price', 'Total plot price')}</td>
                </tr>
                <tr>
                  <th>Advance Payment Received</th>
                  <td>{field('down', 'Advance payment received')}</td>
                </tr>
                <tr>
                  <th>Balance Amount</th>
                  <td>{field('balance', 'Balance amount')}</td>
                </tr>
              </tbody>
            </table>
          </section>
          <section
            className="allotment-paper allotment-payment"
            aria-label="Installment plan and terms page"
          >
            <h2 className="allotment-red">INSTALLMENT PLAN</h2>
            <p className="allotment-plan-intro">Installment plan for this plot:</p>
            <table className="allotment-schedule">
              <tbody>
                <tr>
                  <td>Total payment</td>
                  <td>{repeated('price')}</td>
                </tr>
                <tr>
                  <td>Advance Payment</td>
                  <td>{repeated('down')}</td>
                </tr>
                <tr>
                  <td>Monthly Installment</td>
                  <td>{field('monthly', 'Monthly installment')}</td>
                </tr>
                <tr>
                  <td>6 monthly Installment</td>
                  <td>{field('sixMonthly', 'Six monthly installment')}</td>
                </tr>
                <tr>
                  <td>Yearly Installment</td>
                  <td>{field('yearly', 'Yearly installment')}</td>
                </tr>
              </tbody>
            </table>
            <h2 className="allotment-section-title">TERMS AND CONDITIONS</h2>
            <ol className="allotment-terms">
              <li>
                <b>Ownership Transfer:</b> The plot is allotted on a leasehold/freehold basis as per
                the rules and regulations of {name || 'the project'} and concerned authorities.
              </li>
              <li>
                <b>Possession:</b> Physical possession of the plot will be handed over to the
                allottee after complete payment of the total plot price and fulfillment of all terms
                and conditions.
              </li>
              <li>
                <b>Maintenance Fund:</b> The allottee shall pay monthly/annual maintenance charges
                as determined by the management for the upkeep of common areas, roads, parks, and
                other amenities.
              </li>
              <li>
                <b>Transferability:</b> The plot can be transferred to another person with prior
                written approval from the management and after payment of applicable transfer fees.
              </li>
              <li>
                <b>Compliance:</b> The allottee must comply with all rules, regulations, and by-laws
                of {name || 'the project'} and concerned government authorities.
              </li>
            </ol>
          </section>
          <section className="allotment-paper" aria-label="Declaration and office approval page">
            <h2 className="allotment-red">DECLARATION BY ALLOTTEE</h2>
            <p className="allotment-declaration">
              I, <b>{repeated('allottee')}</b>, son/daughter/wife of <b>{repeated('relative')}</b>,
              resident of <b>{repeated('address')}</b>, do hereby accept the above-mentioned plot
              allotment and all terms and conditions mentioned in this letter. I agree to abide by
              all rules, regulations, and by-laws of {name || 'the project'} and undertake to make
              all payments as per the schedule.
            </p>
            <p>
              I confirm that the information provided by me in the application form is true and
              correct. I understand that any misrepresentation or concealment of facts may result in
              cancellation of allotment without any refund.
            </p>
            <div className="allotment-signing">
              <p>
                <b>Signature of Allottee:</b> <span className="allotment-signature" />
              </p>
              <label>
                <b>Date:</b> {field('signedDate', 'Allottee signing date', false, 30)}
              </label>
              <p>
                <b>CNIC:</b> {repeated('cnic')}
              </p>
            </div>
            <h2 className="allotment-section-title">FOR OFFICIAL USE ONLY</h2>
            <table className="allotment-official">
              <thead>
                <tr>
                  <td>Verified By</td>
                  <td>Approved By</td>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    <label>Name: {field('verifiedName', 'Verified by name')}</label>
                  </td>
                  <td>
                    <label>Name: {field('approvedName', 'Approved by name')}</label>
                  </td>
                </tr>
                <tr>
                  <td>
                    <label>
                      Designation: {field('verifiedDesignation', 'Verifier designation')}
                    </label>
                  </td>
                  <td>
                    <label>
                      Designation: {field('approvedDesignation', 'Approver designation')}
                    </label>
                  </td>
                </tr>
                <tr>
                  <td>
                    Signature: <span className="allotment-signature" />
                  </td>
                  <td>
                    Signature: <span className="allotment-signature" />
                  </td>
                </tr>
                <tr>
                  <td>
                    <label>Date: {field('verifiedDate', 'Verification date', false, 30)}</label>
                  </td>
                  <td>
                    <label>Date: {field('approvedDate', 'Approval date', false, 30)}</label>
                  </td>
                </tr>
              </tbody>
            </table>
            <p className="allotment-seal">
              <b>OFFICE SEAL</b>
            </p>
            <h2 className="allotment-section-title">
              {name ? name + ' – ' : ''}CONTACT INFORMATION
            </h2>
            <table className="allotment-contact">
              <tbody>
                <tr>
                  <th>Project Office Address</th>
                  <td>{field('officeAddress', 'Project office address', true, 180)}</td>
                </tr>
                <tr>
                  <th>Phone</th>
                  <td>{field('officePhone', 'Project office phone', false, 40)}</td>
                </tr>
                <tr>
                  <th>Email</th>
                  <td>{field('officeEmail', 'Project office email')}</td>
                </tr>
                <tr>
                  <th>Website</th>
                  <td>{field('officeWebsite', 'Project website')}</td>
                </tr>
              </tbody>
            </table>
            <p className="allotment-footer">
              <i>
                This is a computer-generated document and does not require a physical signature if
                properly verified through official channels.
              </i>
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
