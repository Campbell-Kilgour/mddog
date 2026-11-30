import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CodeBlock,
  CodeCopiedIcon,
  CopyIcon,
  ExpandIcon,
  KeyPress,
  MddogFrame,
  OcticonCheck,
  OcticonCopy,
  Page,
  type PointerStep,
  StatusBar,
  Tip,
  useInView,
  useLoop,
  usePointer,
} from '@/components/mddog-frame';
import { previewLabels } from '@/components/mddog-preview-labels';
import { PlanDiagram, PlanDiagramSvg, WideTable } from '@/components/mddog-previews';
import { cn } from '@/lib/cn';

type PreviewProps = { className?: string };

const phrase = 'None for force pushes';

type SelectStep = PointerStep<'phrase' | 'word'> & { sel?: number; word?: boolean; key?: string; copied?: boolean; ms: number };

const selectSteps: SelectStep[] = [
  { id: 0, at: 'rest', ms: 900 },
  { id: 1, at: 'phrase', frac: 0, ms: 700 },
  ...Array.from({ length: 10 }, (_, i) => ({ id: 2 + i, at: 'phrase' as const, frac: (i + 1) / 10, drag: true, sel: Math.round(((i + 1) / 10) * phrase.length), ms: 70 })),
  { id: 12, at: 'phrase', frac: 1, sel: phrase.length, ms: 500 },
  { id: 13, at: 'phrase', frac: 1, sel: phrase.length, key: 'Cmd-c', copied: true, ms: 1800 },
  { id: 14, at: 'word', sel: phrase.length, ms: 800 },
  { id: 15, at: 'word', press: true, ms: 160 },
  { id: 16, at: 'word', press: true, word: true, ms: 1500 },
  { id: 17, at: 'rest', word: true, ms: 700 },
];

export function SelectPreview({ className }: PreviewProps) {
  const [frame, inView] = useInView<HTMLElement>();
  const step = useLoop(selectSteps, 1, inView, { ...selectSteps.find((s) => s.copied)!, key: undefined });
  const { stage, keep, pointer } = usePointer(step);
  const sel = step.sel ?? 0;
  return (
    <MddogFrame
      ref={frame}
      label={previewLabels.SelectPreview}
      command="mdd handbook.md"
      className={className}
      rows={9}
      bar={<StatusBar left={step.copied ? ' Copied the selection ' : 'handbook.md'} />}
    >
      <div ref={stage} className="lp-click-stage">
        <Page>
          <h2>Treats</h2>
          <p>
            Three treats per merged PR and one per green build.{' '}
            <span ref={keep('phrase')}>
              {sel > 0 && <span className="mdd-sel">{phrase.slice(0, sel)}</span>}
              {phrase.slice(sel)}
            </span>
            , however good the reason, and{' '}
            <span ref={keep('word')} className={cn(step.word && 'mdd-sel')}>
              finance
            </span>{' '}
            checks the count every month.
          </p>
        </Page>
        {pointer}
      </div>
      <KeyPress id={step.id} label={step.key} />
    </MddogFrame>
  );
}

type CopyStep = PointerStep<'copy'> & { copied?: boolean; ms: number };

const copySteps: CopyStep[] = [
  { id: 0, at: 'rest', ms: 1000 },
  { id: 1, at: 'copy', ms: 1000 },
  { id: 2, at: 'copy', press: true, copied: true, ms: 1300 },
  { id: 3, at: 'rest', copied: true, ms: 700 },
  { id: 4, at: 'rest', ms: 800 },
];

export function CodeCopyPreview({ className }: PreviewProps) {
  const [frame, inView] = useInView<HTMLElement>();
  const step = useLoop(copySteps, 1, inView, { ...copySteps[2], press: false });
  const { stage, keep, pointer } = usePointer(step);
  const hover = step.at === 'copy';
  return (
    <MddogFrame
      ref={frame}
      label={previewLabels.CodeCopyPreview}
      command="mdd install.md"
      className={className}
      rows={11}
      bar={<StatusBar left={step.copied ? ' Copied the code ' : 'install.md'} />}
    >
      <div ref={stage} className="lp-click-stage">
        <Page>
          <h2>Install</h2>
          <p>Run this in your terminal:</p>
          <CodeBlock
            button={
              <span ref={keep('copy')} className={cn('mdd-copy', hover && 'lp-hovered')} data-copied={step.copied || undefined}>
                {step.copied ? <CodeCopiedIcon /> : <CopyIcon />}
                {step.copied ? <Tip>Copied!</Tip> : hover && <Tip>Copy code to clipboard</Tip>}
              </span>
            }
          >
            <span className="mdd-line">curl -fsSL https://mddog.pages.dev/install.sh | sh</span>
          </CodeBlock>
        </Page>
        {pointer}
      </div>
    </MddogFrame>
  );
}

type ScrollStep = PointerStep<'bar'> & { scroll: number; ms: number };

const dragTo = (from: number, to: number, id: number): ScrollStep[] =>
  Array.from({ length: 14 }, (_, i) => ({ id: id + i, at: 'bar', bottom: true, drag: true, scroll: from + ((to - from) * (i + 1)) / 14, ms: 60 }));

const scrollSteps: ScrollStep[] = [
  { id: 0, at: 'rest', scroll: 0, ms: 1000 },
  { id: 1, at: 'bar', bottom: true, scroll: 0, ms: 800 },
  { id: 2, at: 'bar', bottom: true, press: true, scroll: 0, ms: 300 },
  ...dragTo(0, 1, 10),
  { id: 30, at: 'bar', bottom: true, scroll: 1, ms: 1300 },
  { id: 31, at: 'bar', bottom: true, press: true, scroll: 1, ms: 300 },
  ...dragTo(1, 0, 40),
  { id: 60, at: 'bar', bottom: true, scroll: 0, ms: 600 },
  { id: 61, at: 'rest', scroll: 0, ms: 900 },
];

export function WideTablePreview({ className }: PreviewProps) {
  const [frame, inView] = useInView<HTMLElement>();
  const step = useLoop(scrollSteps, 1, inView, scrollSteps.find((s) => s.id === 30));
  const scroller = useRef<HTMLDivElement | null>(null);
  const [shown, setShown] = useState(0.5);
  useEffect(() => {
    const measure = () => {
      const el = scroller.current;
      if (el) setShown(el.clientWidth / el.scrollWidth);
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);
  const at = useMemo(() => ({ ...step, frac: shown / 2 + step.scroll * (1 - shown) }), [step, shown]);
  const { stage, keep, pointer } = usePointer(at);
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = step.scroll * (el.scrollWidth - el.clientWidth);
  }, [step]);
  return (
    <MddogFrame
      ref={frame}
      label={previewLabels.WideTablePreview}
      command="mdd bark-log.md"
      className={className}
      bar={<StatusBar left="bark-log.md" />}
    >
      <div ref={stage} className="lp-click-stage">
        <WideTable
          scroller={(el) => {
            scroller.current = el;
            keep('bar')(el);
          }}
        />
        {pointer}
      </div>
    </MddogFrame>
  );
}

type DiagramStep = PointerStep<'expand' | 'dcopy'> & { expanded?: boolean; dcopied?: boolean; key?: string; ms: number };

const diagramSteps: DiagramStep[] = [
  { id: 0, at: 'rest', ms: 900 },
  { id: 1, at: 'expand', ms: 800 },
  { id: 2, at: 'expand', press: true, expanded: true, ms: 1600 },
  { id: 3, at: 'rest', key: 'Esc', ms: 900 },
  { id: 4, at: 'dcopy', ms: 800 },
  { id: 5, at: 'dcopy', press: true, dcopied: true, ms: 1300 },
  { id: 6, at: 'rest', dcopied: true, ms: 700 },
  { id: 7, at: 'rest', ms: 600 },
];

export function DiagramButtonsPreview({ className }: PreviewProps) {
  const [frame, inView] = useInView<HTMLElement>();
  const step = useLoop(diagramSteps, 1, inView, { ...diagramSteps[5], press: false });
  const { stage, keep, pointer } = usePointer(step);
  const bar = step.expanded ? (
    <StatusBar
      left="on-call.md"
      hints={[
        ['q', 'quit'],
        ['Esc', 'back to the page'],
      ]}
    />
  ) : (
    <StatusBar left={step.dcopied ? ' Copied the diagram source ' : 'on-call.md'} />
  );
  return (
    <MddogFrame ref={frame} label={previewLabels.DiagramButtonsPreview} command="mdd on-call.md" className={className} rows={16} bar={bar}>
      <div ref={stage} className="lp-click-stage">
        {step.expanded ? (
          <div className="mdd-expanded">
            <PlanDiagramSvg />
          </div>
        ) : (
          <Page>
            <h2>How an incident gets opened</h2>
            <PlanDiagram
              buttons={
                <div className="mdd-diagram-buttons">
                  <span ref={keep('expand')} className={cn(step.at === 'expand' && 'lp-hovered')}>
                    <ExpandIcon />
                  </span>
                  <span ref={keep('dcopy')} className={cn(step.at === 'dcopy' && 'lp-hovered')} data-copied={step.dcopied || undefined}>
                    {step.dcopied ? <OcticonCheck /> : <OcticonCopy />}
                    {step.dcopied && <Tip>Copied!</Tip>}
                  </span>
                </div>
              }
            />
          </Page>
        )}
        {pointer}
      </div>
      <KeyPress id={step.id} label={step.key} />
    </MddogFrame>
  );
}

type DetailsStep = PointerStep<'summary'> & { open?: boolean; ms: number };

const detailsSteps: DetailsStep[] = [
  { id: 0, at: 'rest', ms: 1000 },
  { id: 1, at: 'summary', ms: 800 },
  { id: 2, at: 'summary', press: true, open: true, ms: 2000 },
  { id: 3, at: 'summary', press: true, ms: 1000 },
  { id: 4, at: 'rest', ms: 600 },
];

export function DetailsPreview({ className }: PreviewProps) {
  const [frame, inView] = useInView<HTMLElement>();
  const step = useLoop(detailsSteps, 1, inView, { ...detailsSteps[2], press: false });
  const { stage, keep, pointer } = usePointer(step);
  return (
    <MddogFrame ref={frame} label={previewLabels.DetailsPreview} command="mdd plan.md" className={className} rows={9} bar={<StatusBar left="plan.md" />}>
      <div ref={stage} className="lp-click-stage">
        <Page>
          <h2>Open questions</h2>
          <details open={step.open ?? false}>
            <summary tabIndex={-1}>
              <span ref={keep('summary')}>Should the cat count as a squirrel?</span>
            </summary>
            <p>No. The cat lives here. Log it as a visitor and don't open an incident.</p>
          </details>
        </Page>
        {pointer}
      </div>
    </MddogFrame>
  );
}

type LinkPage = 'readme' | 'onboarding' | 'walk';

type LinkStep = PointerStep<'guide' | 'log'> & { page: LinkPage; hover?: string; key?: string; ms: number };

const linkSteps: LinkStep[] = [
  { id: 0, at: 'rest', page: 'readme', ms: 1000 },
  { id: 1, at: 'guide', page: 'readme', hover: 'docs/onboarding.md', ms: 1100 },
  { id: 2, at: 'guide', press: true, page: 'onboarding', ms: 1800 },
  { id: 3, at: 'rest', page: 'readme', key: 'Backspace', ms: 1300 },
  { id: 4, at: 'log', page: 'readme', hover: 'walk-log.md#tuesday', ms: 1100 },
  { id: 5, at: 'log', press: true, page: 'walk', ms: 1800 },
  { id: 6, at: 'rest', page: 'readme', key: 'Ctrl-o', ms: 1400 },
];

const linkFiles: Record<LinkPage, string> = { readme: 'README.md', onboarding: 'docs/onboarding.md', walk: 'walk-log.md' };

export function LinksPreview({ className }: PreviewProps) {
  const [frame, inView] = useInView<HTMLElement>();
  const step = useLoop(linkSteps, 1, inView, linkSteps[1]);
  const { stage, keep, pointer } = usePointer(step);
  return (
    <MddogFrame
      ref={frame}
      label={previewLabels.LinksPreview}
      command="mdd README.md"
      className={className}
      rows={10}
      bar={<StatusBar left={step.hover ?? linkFiles[step.page]} pos={step.page === 'walk' ? '60%' : '0%'} />}
    >
      <div ref={stage} className="lp-click-stage">
        <Page>
          {step.page === 'readme' && (
            <>
              <h2>Good Boy Inc</h2>
              <p>
                Docs, plans, and incident notes for the team. New hires should start with the{' '}
                <a ref={keep('guide')}>onboarding guide</a>.
              </p>
              <p>
                For where everyone went this week, see the <a ref={keep('log')}>walk log</a>.
              </p>
            </>
          )}
          {step.page === 'onboarding' && (
            <>
              <h2>Getting started</h2>
              <p>Your first week, day by day. Meet the team, sniff the codebase, and pick a bed near the window.</p>
            </>
          )}
          {step.page === 'walk' && (
            <>
              <h2>Tuesday</h2>
              <p>Two walks, 3 km each. The second one was cut short when the rain started.</p>
            </>
          )}
        </Page>
        {pointer}
      </div>
      <KeyPress id={step.id} label={step.key} />
    </MddogFrame>
  );
}
