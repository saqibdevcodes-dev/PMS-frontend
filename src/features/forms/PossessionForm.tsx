import { useLetterRecord, useSaveLetter, type SavedLetter } from '../documents/use-letter-record';
import { useState } from 'react';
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
import './possession-form.css';

export default function PossessionForm() {
  useLocale();
  const projectId = usePreferences((state) => state.projectId);
  const letter = useLetterRecord(projectId);
  if (letter.requested && letter.isPending) return <p role="status">Loading letter...</p>;
  if (letter.requested && letter.error)
    return <ErrorState error={letter.error} retry={() => void letter.refetch()} />;
  return (
    <PossessionEditor
      key={projectId + (letter.data?.id ?? '')}
      projectId={projectId}
      initial={letter.data}
    />
  );
}

function PossessionEditor({ projectId, initial }: { projectId: string; initial?: SavedLetter }) {
  const permitted = can('bookings.read') || can('documents.manage');
  const saved = initial?.content;
  const saveLetter = useSaveLetter(projectId, 'Possession', initial);
  const project = useProjectBranding(projectId, permitted);
  const [values, setValues] = useState<Record<string, string>>(
    saved?.values ?? {
      date: new Date().toLocaleString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
    },
  );
  const [hasAttorney, setHasAttorney] = useState(Boolean(saved?.hasAttorney));
  const [dirty, setDirty] = useState(false);
  const [printing, setPrinting] = useState(false);
  useUnsavedChanges(dirty);
  if (!permitted) return <Unauthorized />;
  if (!projectId) return <ProjectRequired />;
  const name = project.data?.printProjectName === false ? '' : (project.data?.name ?? '');
  const showLogo = project.data?.printLogo !== false && !!project.data?.logoId;
  const field = (key: string, label: string, limit = 70) => (
    <span className="possession-entry">
      <input
        aria-label={label}
        placeholder={label}
        maxLength={limit}
        value={values[key] ?? ''}
        onChange={(e) => {
          setValues((old) => ({ ...old, [key]: e.target.value }));
          setDirty(true);
        }}
      />
      <span className="possession-print-value">{values[key] || '\u00a0'}</span>
    </span>
  );
  const print = async (shouldPrint = true) => {
    if (!project.data || project.isFetching || printing) return;
    setPrinting(true);
    try {
      await saveLetter({ values, hasAttorney });
      toast.success(shouldPrint ? 'Letter ready to print' : 'Letter saved');
      setDirty(false);
      if (shouldPrint) await printSection('print-possession-active');
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setPrinting(false);
    }
  };
  return (
    <div className="possession-form-page">
      <style media="print">{'@page { size: A4 landscape; margin: 0; }'}</style>
      <PageHeading
        title={t('Possession letter')}
        description={t('Fill the highlighted fields, then print the possession slip.')}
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
              onClick={() => void print()}
              disabled={!project.data || project.isFetching || printing}
            >
              <Printer size={15} />
              {t('Save and print')}
            </Button>
          </>
        }
      />
      <p className="document-notice">
        {t(
          'Save and print stores a copy in letter history. This slip does not submit an application or change possession records. Unsaved entries are cleared when you leave this page.',
        )}
      </p>
      {project.isError && <ErrorState error={project.error} retry={() => void project.refetch()} />}
      <div className="possession-scroll">
        <section
          className="possession-paper"
          dir="ltr"
          aria-label="Possession application document receiving slip"
        >
          <header className="possession-header">
            {showLogo && (
              <ProjectLogo
                projectId={projectId}
                logoId={project.data?.logoId ?? null}
                name={name}
              />
            )}
            <div>
              <h1>POSSESSION APPLICATION DOCUMENT RECEIVING SLIP</h1>
              <p className="possession-project-name">{name}</p>
            </div>
          </header>
          <div className="possession-date">
            <label>
              <b>Dated</b>
              {field('date', 'Slip date and time', 40)}
            </label>
          </div>
          <p className="possession-intro">
            Your possession application against App No.{' '}
            {field('application', 'Application number', 25)} has been initiated, further details are
            as follows
          </p>
          <div className="possession-member-box">
            <div className="possession-member-main">
              <div className="possession-member-heading">
                <b>Member’s Detail</b>
                <label>Reference No. {field('reference', 'Reference number', 40)}</label>
              </div>
              <label>Member’s Name {field('memberName', 'Member name')}</label>
              <label>Member’s CNIC {field('memberCnic', 'Member CNIC', 25)}</label>
            </div>
            <div className="possession-plot">
              <label>Plot No. {field('plot', 'Plot number', 30)}</label>
              <label className="possession-payment">
                ChNo/PO/DDNo. {field('instrument', 'Cheque, pay order or demand draft number', 50)}
              </label>
            </div>
          </div>
          <div className="possession-attorney-box">
            <label className="possession-attorney-choice">
              Attorney involved
              <select
                aria-label="Attorney involved"
                value={hasAttorney ? 'YES' : 'NO'}
                onChange={(e) => {
                  setHasAttorney(e.target.value === 'YES');
                  setDirty(true);
                }}
              >
                <option value="NO">NO</option>
                <option value="YES">YES</option>
              </select>
              <span className="possession-print-value">{hasAttorney ? 'YES' : 'NO'}</span>
            </label>
            <div className="possession-attorney-details" hidden={!hasAttorney}>
              <label>Attorney’s Name {field('attorneyName', 'Attorney name')}</label>
              <div className="possession-attorney-contact">
                <label>Attorney’s CNIC {field('attorneyCnic', 'Attorney CNIC', 25)}</label>
                <label>
                  Attorney’s Cell {field('attorneyPhone', 'Attorney contact number', 30)}
                </label>
              </div>
            </div>
          </div>
          <footer className="possession-office">
            <label>CRO ID {field('cro', 'CRO ID or name')}</label>
            <label>Office Name {field('office', 'Office name')}</label>
          </footer>
        </section>
      </div>
    </div>
  );
}
