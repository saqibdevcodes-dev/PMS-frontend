import { useCallback, useId, useRef, useState } from 'react';
import * as Menu from '@radix-ui/react-dropdown-menu';
import { Check, ChevronDown, ChevronRight, Search } from 'lucide-react';
import { t, useLocale } from '../../lib/i18n';
import type { ReportDefinition } from './report-config';
import './report-picker.css';

export function ReportPicker({
  reports,
  value,
  onChange,
}: {
  reports: ReportDefinition[];
  value: string;
  onChange: (kind: string) => void;
}) {
  const language = useLocale();
  const selectionId = useId();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [narrow, setNarrow] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  const focusSearchOnOpen = useCallback((input: HTMLInputElement | null) => {
    search.current = input;
    if (input) requestAnimationFrame(() => input.isConnected && input.focus());
  }, []);
  const content = useRef<HTMLDivElement>(null);
  const selected = reports.find((report) => report.kind === value);
  const categories = [...new Set(reports.map((report) => report.category))];
  const term = query.trim().toLocaleLowerCase();
  const matches = reports.filter((report) =>
    [report.label, t(report.label), report.category, t(report.category), report.kind].some(
      (entry) => entry.toLocaleLowerCase().includes(term),
    ),
  );
  const submenu = reports.filter((report) => report.category === category);
  const categoryItem = (name: string) => (
    <>
      <span>{t(name)}</span>
      <span className="report-picker-indicators">
        {name === selected?.category && <Check size={14} aria-hidden />}
        <ChevronRight size={14} className="report-picker-chevron" aria-hidden />
      </span>
    </>
  );
  const reportItem = (report: ReportDefinition, showCategory = false) => (
    <Menu.Item
      key={report.kind}
      className="actions-menu-item report-picker-item"
      data-selected={report.kind === value || undefined}
      aria-current={report.kind === value ? 'true' : undefined}
      onSelect={() => onChange(report.kind)}
    >
      <span>
        {t(report.label)}
        {showCategory && <small>{t(report.category)}</small>}
      </span>
      {report.kind === value && <Check size={15} aria-hidden />}
    </Menu.Item>
  );

  return (
    <Menu.Root
      dir={language === 'en' ? 'ltr' : 'rtl'}
      onOpenChange={(open) => {
        if (open) {
          setQuery('');
          setCategory('');
          setNarrow(window.matchMedia('(max-width: 650px)').matches);
        }
      }}
    >
      <Menu.Trigger
        id="report-kind"
        type="button"
        className="report-picker-trigger"
        aria-label={t('Report')}
        aria-describedby={selectionId}
      >
        <span id={selectionId}>{t(selected?.label ?? 'Report')}</span>
        <ChevronDown size={15} aria-hidden />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          className="actions-menu report-picker-menu"
          ref={content}
          align="start"
          sideOffset={4}
          collisionPadding={8}
          onKeyDownCapture={(event) => {
            if (event.key === 'Tab' && event.target !== search.current) {
              event.preventDefault();
              search.current?.focus();
            }
          }}
        >
          <div className="report-picker-search">
            <Search size={15} aria-hidden />
            <input
              ref={focusSearchOnOpen}
              type="search"
              value={query}
              aria-label={t('Search reports')}
              placeholder={t('Search reports')}
              onChange={(event) => {
                setQuery(event.target.value);
                setCategory('');
              }}
              onKeyDown={(event) => {
                if (event.key === 'Escape') return;
                event.stopPropagation();
                if (['ArrowDown', 'ArrowUp', 'Tab', 'Enter'].includes(event.key)) {
                  event.preventDefault();
                  const items = content.current?.querySelectorAll<HTMLElement>('[role="menuitem"]');
                  if (event.key === 'Enter' && term && matches.length === 1) items?.[0]?.click();
                  else if (event.key === 'ArrowUp' || event.shiftKey)
                    items?.[items.length - 1]?.focus();
                  else items?.[0]?.focus();
                }
              }}
            />
          </div>
          {term ? (
            matches.length ? (
              matches.map((report) => reportItem(report, true))
            ) : (
              <p className="report-picker-empty" role="status">
                {t('No matching reports.')}
              </p>
            )
          ) : narrow && category ? (
            <>
              <Menu.Item
                className="actions-menu-item"
                onSelect={(event) => {
                  event.preventDefault();
                  setCategory('');
                  search.current?.focus();
                }}
              >
                {t('Back to report categories')}
              </Menu.Item>
              <Menu.Label className="report-picker-label">{t(category)}</Menu.Label>
              {submenu.map((report) => reportItem(report))}
            </>
          ) : (
            categories.map((name) =>
              narrow ? (
                <Menu.Item
                  key={name}
                  className="actions-menu-item report-picker-item"
                  data-selected={name === selected?.category || undefined}
                  onSelect={(event) => {
                    event.preventDefault();
                    setCategory(name);
                    search.current?.focus();
                  }}
                >
                  {categoryItem(name)}
                </Menu.Item>
              ) : (
                <Menu.Sub key={name}>
                  <Menu.SubTrigger
                    className="actions-menu-item report-picker-item"
                    data-selected={name === selected?.category || undefined}
                  >
                    {categoryItem(name)}
                  </Menu.SubTrigger>
                  <Menu.Portal>
                    <Menu.SubContent
                      className="actions-menu report-picker-menu"
                      sideOffset={2}
                      collisionPadding={8}
                    >
                      {reports
                        .filter((report) => report.category === name)
                        .map((report) => reportItem(report))}
                    </Menu.SubContent>
                  </Menu.Portal>
                </Menu.Sub>
              ),
            )
          )}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
