import { useLetterRecord, useSaveLetter, type SavedLetter } from '../documents/use-letter-record';
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { Printer, ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import { ProjectLogo, useProjectBranding } from '../../components/ProjectLogo';
import { Button, PageHeading, ErrorState } from '../../components/ui';
import { ProjectRequired, Unauthorized } from '../resources/ResourcePage';
import { usePreferences } from '../../stores/preferences';
import { can } from '../../stores/auth';
import { useUnsavedChanges } from '../../hooks/use-unsaved';
import { printSection } from '../../platform/adapter';
import { errorMessage } from '../../lib/error-messages';
import { t, useLocale } from '../../lib/i18n';
import './transfer-form.css';

type Field = {
  key: string;
  label: string;
  x: number;
  y: number;
  width: number;
  maxLength: number;
  numeric?: boolean;
};
export const transferFields: Field[] = [
  { key: 'number', label: 'Transfer form number', x: 511, y: 19, width: 51, maxLength: 24 },
  { key: 'membership', label: 'Membership form number', x: 534, y: 37, width: 28, maxLength: 24 },
  { key: 'date', label: 'Date of issue', x: 481, y: 55, width: 81, maxLength: 20 },
  { key: 'unit', label: 'Unit code', x: 414, y: 161, width: 148, maxLength: 35 },
  { key: 'assignerName', label: 'Current owner name', x: 94, y: 218, width: 172, maxLength: 60 },
  {
    key: 'assignerFather',
    label: 'Current owner father or spouse name',
    x: 394,
    y: 218,
    width: 168,
    maxLength: 60,
  },
  {
    key: 'assignerCnic',
    label: 'Current owner CNIC',
    x: 95,
    y: 247,
    width: 205,
    maxLength: 25,
    numeric: true,
  },
  {
    key: 'assignerPhone',
    label: 'Current owner contact number',
    x: 370,
    y: 247,
    width: 192,
    maxLength: 30,
  },
  {
    key: 'assignerAddress1',
    label: 'Current owner permanent address line 1',
    x: 168,
    y: 276,
    width: 394,
    maxLength: 110,
  },
  {
    key: 'assignerAddress2',
    label: 'Current owner permanent address line 2',
    x: 57,
    y: 304,
    width: 505,
    maxLength: 140,
  },
  { key: 'assigneeName', label: 'New owner name', x: 94, y: 351, width: 172, maxLength: 60 },
  {
    key: 'assigneeFather',
    label: 'New owner father or spouse name',
    x: 394,
    y: 351,
    width: 168,
    maxLength: 60,
  },
  {
    key: 'assigneeCnic',
    label: 'New owner CNIC',
    x: 95,
    y: 380,
    width: 205,
    maxLength: 25,
    numeric: true,
  },
  {
    key: 'assigneePhone',
    label: 'New owner contact number',
    x: 370,
    y: 380,
    width: 192,
    maxLength: 30,
  },
  {
    key: 'assigneeAddress1',
    label: 'New owner permanent address line 1',
    x: 168,
    y: 409,
    width: 394,
    maxLength: 110,
  },
  {
    key: 'assigneeAddress2',
    label: 'New owner permanent address line 2',
    x: 57,
    y: 437,
    width: 505,
    maxLength: 140,
  },
  { key: 'remarks1', label: 'Remarks line 1', x: 126, y: 618, width: 422, maxLength: 150 },
  { key: 'remarks2', label: 'Remarks line 2', x: 126, y: 627, width: 422, maxLength: 150 },
];
const box = (x: number, y: number, width: number, height = 15): CSSProperties => ({
  left: `calc(var(--transfer-unit) * ${x})`,
  top: `calc(var(--transfer-unit) * ${y})`,
  width: `calc(var(--transfer-unit) * ${width})`,
  height: `calc(var(--transfer-unit) * ${height})`,
});

function PaperValue({
  value,
  width,
  fontSize = 11,
  height = 15,
}: {
  value: string;
  width: number;
  fontSize?: number;
  height?: number;
}) {
  const text = useRef<SVGTextElement>(null);
  useLayoutEffect(() => {
    text.current?.removeAttribute('textLength');
    const measured = text.current?.getComputedTextLength?.() ?? value.length * fontSize * 0.6;
    if (measured > width - 2) text.current?.setAttribute('textLength', String(width - 2));
  }, [value, width, fontSize]);
  return (
    <svg className="transfer-print-value" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <text
        ref={text}
        x="1"
        y={height - 4}
        fontFamily="Arial, sans-serif"
        fontSize={fontSize}
        lengthAdjust="spacingAndGlyphs"
      >
        {value}
      </text>
    </svg>
  );
}

export default function TransferForm() {
  useLocale();
  const projectId = usePreferences((state) => state.projectId);
  const letter = useLetterRecord(projectId);
  if (letter.requested && letter.isPending) return <p role="status">Loading letter...</p>;
  if (letter.requested && letter.error)
    return <ErrorState error={letter.error} retry={() => void letter.refetch()} />;
  return (
    <TransferEditor
      key={projectId + (letter.data?.id ?? '')}
      projectId={projectId}
      initial={letter.data}
    />
  );
}
function TransferEditor({ projectId, initial }: { projectId: string; initial?: SavedLetter }) {
  const permitted = can('transfers.request') || can('transfers.approve') || can('documents.manage');
  const saved = initial?.content;
  const saveLetter = useSaveLetter(projectId, 'Transfer', initial);
  const project = useProjectBranding(projectId, permitted);
  const [values, setValues] = useState<Record<string, string>>(
    saved?.values ?? {
      date: new Date().toLocaleDateString('en-GB'),
    },
  );
  const [dirty, setDirty] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [templateState, setTemplateState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [templateAttempt, setTemplateAttempt] = useState(0);
  useUnsavedChanges(dirty);
  if (!permitted) return <Unauthorized />;
  if (!projectId) return <ProjectRequired />;
  const name = project.data?.printProjectName === false ? '' : (project.data?.name ?? '');
  const showLogo = project.data?.printLogo !== false && !!project.data?.logoId;
  const print = async (shouldPrint = true) => {
    if (!project.data || project.isFetching || printing || templateState !== 'ready') return;
    setPrinting(true);
    try {
      await saveLetter({ values });
      toast.success(shouldPrint ? 'Letter ready to print' : 'Letter saved');
      setDirty(false);
      if (shouldPrint) await printSection('print-transfer-form-active');
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setPrinting(false);
    }
  };
  return (
    <div className="transfer-form-page">
      <style media="print">{'@page { size: 614.5pt 794.5pt; margin: 0; }'}</style>
      <PageHeading
        title={t('Transfer form')}
        description={t('Fill the highlighted fields, then print the transfer form.')}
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
              disabled={
                !project.data || project.isFetching || printing || templateState !== 'ready'
              }
            >
              {t(initial ? 'Save changes' : 'Save letter')}
            </Button>
            <Button
              onClick={() => void print()}
              disabled={
                !project.data || project.isFetching || printing || templateState !== 'ready'
              }
            >
              <Printer size={15} />
              {t('Save and print')}
            </Button>
          </>
        }
      />
      <p className="document-notice">
        {t(
          'Assigner means current owner. Assignee means new owner. Save and print stores a copy in letter history. It does not change property ownership. Unsaved entries are cleared when you leave this page.',
        )}
      </p>
      {project.isError && <ErrorState error={project.error} retry={() => void project.refetch()} />}
      {templateState === 'error' && (
        <ErrorState
          error={new Error(t('The transfer form template could not be loaded. Please try again.'))}
          retry={() => {
            setTemplateState('loading');
            setTemplateAttempt((attempt) => attempt + 1);
          }}
        />
      )}
      <div className="transfer-form-scroll">
        <div className="transfer-paper" aria-label={t('Transfer form')} dir="ltr">
          <img
            className="transfer-layout"
            key={templateAttempt}
            src="/forms/transfer-layout.svg"
            onLoad={() => setTemplateState('ready')}
            onError={() => setTemplateState('error')}
            alt=""
            aria-hidden="true"
          />
          <img
            className="transfer-input-guides"
            src="/forms/transfer-input-guides.svg"
            alt=""
            aria-hidden="true"
          />
          <div className="transfer-project-logo" style={box(58, 10, 90, 79)}>
            {showLogo && <ProjectLogo logoId={project.data?.logoId ?? null} name={name} />}
          </div>
          <div className="transfer-project-heading" style={box(182, 69, 260, 26)} title={name}>
            <PaperValue value={name} width={260} fontSize={24} height={26} />
          </div>
          <div className="transfer-watermark" style={box(204, 278, 175, 244)} aria-hidden="true">
            {showLogo && project.data?.logoId && (
              <ProjectLogo logoId={project.data.logoId} name={name} />
            )}
          </div>
          <div className="transfer-field transfer-project-field" style={box(100, 161, 239)}>
            <input aria-label={t('Project')} value={name} readOnly tabIndex={-1} />
            <PaperValue value={name} width={239} />
          </div>
          {transferFields.map((field) => (
            <div
              className="transfer-field"
              key={field.key}
              style={box(field.x, field.y, field.width)}
            >
              <input
                aria-label={t(field.label)}
                value={values[field.key] ?? ''}
                maxLength={field.maxLength}
                inputMode={field.numeric ? 'numeric' : 'text'}
                autoComplete="off"
                spellCheck={false}
                onChange={(event) => {
                  setDirty(true);
                  setValues((current) => ({ ...current, [field.key]: event.target.value }));
                }}
              />
              <PaperValue
                value={values[field.key] ?? ''}
                width={field.width}
                fontSize={field.key.startsWith('remarks') ? 9 : 11}
              />
            </div>
          ))}
          <div className="transfer-declaration-project" style={box(57, 508, 505, 17)}>
            <PaperValue value={name ? name + '.' : ''} width={505} fontSize={12} />
          </div>
        </div>
      </div>
    </div>
  );
}
