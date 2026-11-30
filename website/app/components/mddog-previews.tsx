import { type ReactNode, type Ref, useEffect, useRef } from 'react';
import { Alert, CodeBlock, ExpandIcon, type Hint, KeyPress, MddogFrame, OcticonCopy, Page, type PointerStep, StatusBar, useInView, useLoop, usePointer } from '@/components/mddog-frame';
import { Marked, type PickerFile, pick, pickerFiles } from '@/components/home-demos';
import { previewLabels } from '@/components/mddog-preview-labels';
import { cn } from '@/lib/cn';

/*
 * Live copies of mddog screenshots. Each one draws the same sample page the
 * screenshot showed, as real text, so visitors can select and copy it.
 */

type PreviewProps = { className?: string };

function Line({ children }: { children?: ReactNode }) {
  return <span className="mdd-line">{children ?? ' '}</span>;
}

export function TablesPreview({ className }: PreviewProps) {
  return (
    <MddogFrame label={previewLabels.TablesPreview} command="mdd markdown.md" className={className} bar={<StatusBar left="markdown.md" />}>
      <Page>
        <h1>Bark parser</h1>
        <Alert kind="tip">
          <p>
            Run <code>bark parse bark-log.md</code> to count this week's barks.
          </p>
        </Alert>
        <h2>Options</h2>
        <table>
          <thead>
            <tr>
              <th>Flag</th>
              <th>What it does</th>
              <th>Default</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><code>--since</code></td>
              <td>Start counting from this day</td>
              <td><code>monday</code></td>
            </tr>
            <tr>
              <td><code>--min-db</code></td>
              <td>Skip barks quieter than this</td>
              <td><code>60</code></td>
            </tr>
            <tr>
              <td><code>--squirrels</code></td>
              <td>Count barks at squirrels</td>
              <td>off</td>
            </tr>
          </tbody>
        </table>
      </Page>
    </MddogFrame>
  );
}

const k = (s: string) => <span className="pl-k">{s}</span>;
const c = (s: string) => <span className="pl-c1">{s}</span>;
const e = (s: string) => <span className="pl-en">{s}</span>;

export function CodePreview({ className }: PreviewProps) {
  return (
    <MddogFrame
      label={previewLabels.CodePreview}
      command="mdd code.md"
      className={className}
      bar={<StatusBar left="code.md" />}
    >
      <Page>
        <h2>How treats get paid</h2>
        <CodeBlock plain>
          <Line>
            {k('fn')} {e('treats')}(pr: {c('&PullRequest')}) {'->'} {c('u32')} {'{'}
          </Line>
          <Line>
            {'    '}{k('if')} pr.{c('force_pushed')} {'{'} {k('return')} {c('0')}; {'}'}
          </Line>
          <Line>
            {'    '}{k('let')} merged = pr.{c('merged')} {k('as')} {c('u32')};
          </Line>
          <Line>
            {'    '}{c('3')} {c('*')} merged + pr.{c('green_builds')}
          </Line>
          <Line>{'}'}</Line>
        </CodeBlock>
        <Alert kind="warning">
          <p>Finance signed off on three treats per merged PR. Don't round up.</p>
        </Alert>
        <CodeBlock>
          <span className="mdd-line pl-del">- 3 * merged</span>
          <span className="mdd-line pl-ins">+ 3 * merged + pr.green_builds</span>
        </CodeBlock>
      </Page>
    </MddogFrame>
  );
}

/** The Mermaid flowchart from the screenshot, drawn by hand in its page coordinates. */
/** The Mermaid flowchart's drawing alone, for the page and for the expanded view. */
export function PlanDiagramSvg({ className }: { className?: string }) {
  // Colors come from the theme's diagram tokens in mddog-preview.css.
  const node = { className: 'mdd-node' };
  const edge = { className: 'mdd-edge', strokeWidth: 2, markerEnd: 'url(#mdd-arrow)' };
  const label = { className: 'mdd-node-label', fontSize: 16, textAnchor: 'middle', dominantBaseline: 'central' } as const;
  return (
      <svg viewBox="24 78 750 206" className={className}>
        <defs>
          <marker id="mdd-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto">
            <path d="M0 0 10 5 0 10z" className="mdd-arrow" />
          </marker>
        </defs>
        <path d="M202 127H265" {...edge} />
        <path d="M219 225.5H265" {...edge} />
        <path d="M410 149.5C440 149.5 445 166 465 166" {...edge} />
        <path d="M371 201C410 201 420 176 456 176" {...edge} />
        <path d="M522 176H568" {...edge} />
        <rect x="98" y="103" width="103.5" height="48.5" rx="2" {...node} />
        <rect x="267" y="102" width="143" height="50.5" rx="10" {...node} />
        <rect x="98" y="201.5" width="121" height="48.5" rx="2" {...node} />
        <rect x="267" y="200.5" width="104" height="50.5" rx="10" {...node} />
        <path d="M490 143.5 522.25 176 490 208.5 457.75 176z" {...node} />
        <rect x="570.5" y="152.5" width="121.5" height="48" rx="2" {...node} />
        <text x="149.75" y="127.25" {...label}>Bark log</text>
        <text x="338.5" y="127.25" {...label}>Parse barks</text>
        <text x="158.5" y="225.75" {...label}>Yard camera</text>
        <text x="319" y="225.75" {...label}>Squirrels</text>
        <text x="490" y="176" {...label}>Real?</text>
        <text x="631.25" y="176.5" {...label}>Page on-call</text>
      </svg>
  );
}

/** The flowchart on the page, with its expand and copy buttons. Pass `buttons` to make them work. */
export function PlanDiagram({ buttons }: { buttons?: ReactNode }) {
  return (
    <div className="mdd-diagram">
      <PlanDiagramSvg />
      {buttons ?? (
        <div className="mdd-diagram-buttons" aria-hidden>
          <span>
            <ExpandIcon />
          </span>
          <span>
            <OcticonCopy />
          </span>
        </div>
      )}
    </div>
  );
}

/**
 * s = 0.6 v + 0.4 (1 − min(d / d_max, 1)), as MathML so the browser
 * typesets it. React's types have no MathML elements, so it goes in as markup.
 */
const scoreFormula = [
  '<math display="block">',
  '<mi>s</mi><mo>=</mo><mn>0.6</mn><mi>v</mi><mo>+</mo><mn>0.4</mn>',
  '<mrow><mo>(</mo><mn>1</mn><mo>−</mo><mi>min</mi>',
  '<mrow><mo>(</mo><mfrac><mi>d</mi><msub><mi>d</mi><mtext>max</mtext></msub></mfrac>',
  '<mo separator="true">,</mo><mn>1</mn><mo>)</mo></mrow>',
  '<mo>)</mo></mrow>',
  '</math>',
].join('');

function ScoreFormula() {
  return <div className="mdd-math" dangerouslySetInnerHTML={{ __html: scoreFormula }} />;
}

export function DiagramPreview({ className }: PreviewProps) {
  return (
    <MddogFrame
      label={previewLabels.DiagramPreview}
      command="mdd on-call.md"
      className={className}
      bar={<StatusBar left="on-call.md" />}
    >
      <Page>
        <h2>How an incident gets opened</h2>
        <PlanDiagram />
        <p>Each bark scores between 0 and 1, from its volume and how close the squirrel was:</p>
        <ScoreFormula />
      </Page>
    </MddogFrame>
  );
}

function Handbook({ current, scrollTo, layout }: { current?: number; scrollTo?: number; layout?: unknown }) {
  const inner = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = inner.current;
    if (!el) return;
    const target = scrollTo ? el.querySelector<HTMLElement>(`[data-toc="${scrollTo}"]`) : null;
    const pad = el.parentElement ? parseFloat(getComputedStyle(el.parentElement).paddingTop) : 0;
    el.style.transform = target ? `translateY(${-(target.offsetTop + pad)}px)` : '';
  }, [scrollTo, layout]);
  let n = 0;
  const t = () => {
    const i = n++;
    return current === undefined || current < 0 ? 'walk' : <mark className={cn(i === current && 'mdd-current')}>walk</mark>;
  };
  return (
    <Page>
      <div ref={inner} className="mdd-scroll-y">
        <h1>Handbook</h1>
        <h2 data-toc="0">Getting started</h2>
        <p>Pick a bed near the window, sniff the codebase, and ask your buddy when the next {t()} is.</p>
        <h2 data-toc="1">Planning your day</h2>
        <p>Book your {t()} before standup. Deep work happens between naps, and most reviews happen after lunch.</p>
        <h2 data-toc="2">On the {t()}</h2>
        <p>Stay on the lead near the road. If it rains, the {t()} gets shorter. It never gets cancelled.</p>
        <h3 data-toc="3">Rain</h3>
        <p>Towels are by the door. Shake off outside, not on the couch.</p>
        <h3 data-toc="4">Squirrels</h3>
        <p>Bark once, then log it in bark-log.md. Don't chase anything up a tree.</p>
        <h2 data-toc="5">Treats</h2>
        <p>Three per merged PR and one per green build. None for force pushes.</p>
        <h2 data-toc="6">Going home</h2>
        <p>Lights off at nine. Leave your toys in the basket.</p>
      </div>
    </Page>
  );
}

const findQuery = 'walk';

type FindStep = { id: number; typed?: number; current: number; key?: string; ms: number };

const findSteps: FindStep[] = [
  { id: 0, current: -1, ms: 1000 },
  { id: 1, typed: 0, current: -1, key: '/', ms: 500 },
  ...Array.from(findQuery, (_, i) => ({ id: 1, typed: i + 1, current: -1, key: '/', ms: 140 })),
  { id: 2, typed: findQuery.length, current: -1, ms: 500 },
  { id: 3, current: 0, key: 'Enter', ms: 1400 },
  { id: 4, current: 1, key: 'n', ms: 1100 },
  { id: 5, current: 2, key: 'n', ms: 1100 },
  { id: 6, current: 3, key: 'n', ms: 1100 },
  { id: 7, current: 2, key: 'N', ms: 1300 },
  { id: 8, current: -1, key: 'Esc', ms: 1400 },
];

export function FindPreview({ className }: PreviewProps) {
  const [frame, inView] = useInView<HTMLElement>();
  const { id, typed, current, key } = useLoop(findSteps, 1, inView, { ...findSteps.find((s) => s.id === 5)!, key: undefined });
  const bar =
    typed !== undefined ? (
      <StatusBar
        left={
          <>
            /{findQuery.slice(0, typed)}
            <span className="mdd-cursor" />
          </>
        }
        hints={[
          ['Enter', 'find'],
          ['Esc', 'cancel'],
        ]}
      />
    ) : current < 0 ? (
      <StatusBar left="handbook.md" />
    ) : (
      <StatusBar
        left={`handbook.md  "${findQuery}" ${current + 1}/4`}
        hints={[
          ['q', 'quit'],
          ['n/N', 'next/prev'],
          ['Esc', 'clear'],
          ['?', 'help'],
        ]}
      />
    );
  return (
    <MddogFrame ref={frame} label={previewLabels.FindPreview} command="mdd handbook.md" className={className} bar={bar}>
      <Handbook current={current} />
      <KeyPress id={id} label={key} />
    </MddogFrame>
  );
}

const tocEntries = [
  'Getting started',
  'Planning your day',
  'On the walk',
  '  Rain',
  '  Squirrels',
  'Treats',
  'Going home',
];

type TocStep = PointerStep<'entry'> & { open: boolean; sel: number; key?: string; ms: number };

const tocSteps: TocStep[] = [
  { id: 0, at: 'rest', open: false, sel: 0, ms: 1200 },
  { id: 1, at: 'rest', open: true, sel: 0, key: 't', ms: 1300 },
  { id: 2, at: 'rest', open: true, sel: 1, key: 'J', ms: 1100 },
  { id: 3, at: 'rest', open: true, sel: 2, key: 'J', ms: 1100 },
  { id: 4, at: 'entry', open: true, sel: 2, ms: 800 },
  { id: 5, at: 'entry', press: true, open: true, sel: 4, ms: 1600 },
  { id: 6, at: 'rest', open: false, sel: 4, key: 't', ms: 1800 },
];

export function TocPreview({ className }: PreviewProps) {
  const [frame, inView] = useInView<HTMLElement>();
  const step = useLoop(tocSteps, 1, inView, { ...tocSteps[5], press: false });
  const { stage, keep, pointer } = usePointer(step);
  return (
    <MddogFrame ref={frame} label={previewLabels.TocPreview} command="mdd handbook.md" className={className} bar={<StatusBar left="handbook.md" />}>
      <div ref={stage} className="lp-click-stage">
        {step.open && (
          <div className="mdd-toc mdd-mono">
            <div className="mdd-toc-title">TABLE OF CONTENTS</div>
            <div className="mdd-toc-rule" />
            {tocEntries.map((entry, i) => (
              <span key={entry} ref={i === 4 ? keep('entry') : undefined} className={cn('mdd-row', i === step.sel && 'mdd-row-selected')}>
                {entry}
              </span>
            ))}
          </div>
        )}
        <Handbook scrollTo={step.sel} layout={step.open} />
        {pointer}
      </div>
      <KeyPress id={step.id} label={step.key} />
    </MddogFrame>
  );
}

const notes = new Set(['bark-log.md', 'walk-log.md', 'vet-visits.md']);
const files: PickerFile[] = pickerFiles.map(([path, ...rest]) => [notes.has(path) ? `notes/${path}` : path, ...rest]);
const fileQuery = 'log';

type FileStep = { id: number; q: string; sel: number; key?: string; open?: boolean; ms: number };

const fileSteps: FileStep[] = [
  { id: 0, q: '', sel: 0, ms: 1300 },
  { id: 1, q: '', sel: 1, key: '↓', ms: 1000 },
  { id: 2, q: '', sel: 2, key: '↓', ms: 1100 },
  ...Array.from(fileQuery, (_, i) => ({ id: 3, q: fileQuery.slice(0, i + 1), sel: 0, ms: 180 })),
  { id: 4, q: fileQuery, sel: 0, ms: 1200 },
  { id: 5, q: fileQuery, sel: 1, key: '↓', ms: 1100 },
  { id: 6, q: fileQuery, sel: 1, key: 'Enter', open: true, ms: 2400 },
];

export function FileListPreview({ className }: PreviewProps) {
  const [frame, inView] = useInView<HTMLElement>();
  const { id, q, sel, key, open } = useLoop(fileSteps, 1, inView, fileSteps.find((s) => s.id === 4));
  const rows = pick(q, files);
  const selected = rows[sel]?.file;
  const hints: Hint[] = [
    ['↑↓', 'move'],
    ['Enter', 'open'],
    ['Esc', 'back'],
    ['Ctrl-u', 'clear'],
    ['Ctrl-t', 'preview'],
  ];
  return (
    <MddogFrame
      ref={frame}
      label={previewLabels.FileListPreview}
      command="mdd"
      className={className}
      bar={open && selected ? <StatusBar left={selected[0]} /> : <StatusBar left={null} hints={hints} pos={null} />}
    >
      {open && selected ? (
        <Page>
          <h1>{selected[1]}</h1>
          <p>{selected[3]}</p>
        </Page>
      ) : (
        <div className="mdd-term mdd-files">
          <div className="mdd-files-head mdd-mono">
            <span className="mdd-bright mdd-b">~/goodboy</span>
            <span className="mdd-dim">{q ? `${rows.length} of ${files.length} files` : `${files.length} files`}</span>
          </div>
          <div className="mdd-bright mdd-b mdd-mono">
            {'> '}
            <span className="mdd-bright">{q}</span>
            <span className="mdd-cursor" />
          </div>
          <div className="mdd-files-rule mdd-mono">{selected && <span className="mdd-files-label mdd-dim"> {selected[0]} </span>}</div>
          <div className="mdd-files-body">
            <div className="mdd-files-list mdd-mono">
              {rows.map(({ file: [path, title, age], hit }, i) => (
                <div key={path} className={cn('mdd-file', i === sel && 'mdd-file-selected')}>
                  <span />
                  <span>
                    <Marked text={path} at={hit} />
                  </span>
                  <span>{title}</span>
                  <span>{age}</span>
                </div>
              ))}
            </div>
            {selected && (
              <Page>
                <h1>{selected[1]}</h1>
                <p>{selected[3]}</p>
              </Page>
            )}
          </div>
        </div>
      )}
      <KeyPress id={id} label={key} />
    </MddogFrame>
  );
}

function Check({ checked }: { checked?: boolean }) {
  return (
    <span className="mdd-check" data-checked={checked || undefined}>
      {checked && (
        <svg viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2 5.2 4.2 7.4 8 3" />
        </svg>
      )}
    </span>
  );
}

/** A footnote's back link, the arrow GitHub draws after its text. */
function BackLink() {
  return (
    <a className="mdd-backref" aria-hidden>
      <svg viewBox="0 0 16 16" fill="currentColor">
        <path d="M4.53 7.47a.75.75 0 0 1 0 1.06L3.31 9.75H10a2.5 2.5 0 0 0 0-5H8.75a.75.75 0 0 1 0-1.5H10a4 4 0 0 1 0 8H3.31l1.22 1.22a.75.75 0 1 1-1.06 1.06l-2.5-2.5a.75.75 0 0 1 0-1.06l2.5-2.5a.75.75 0 0 1 1.06 0Z" />
      </svg>
    </a>
  );
}

/** The page of docs/markdown, drawn as mddog draws plan.md in github-dark. Click "Open questions" to open it. */
export function MarkdownPreview({ className }: PreviewProps) {
  return (
    <MddogFrame
      label={previewLabels.MarkdownPreview}
      command="mdd plan.md"
      className={className}
      rows={78}
      bar={<StatusBar left="plan.md" />}
    >
      <Page>
        <table className="mdd-front">
          <tbody>
            <tr>
              <th>title</th>
              <td>Release plan</td>
            </tr>
            <tr>
              <th>version</th>
              <td>2.0</td>
            </tr>
            <tr>
              <th>owner</th>
              <td>pack-leads</td>
            </tr>
          </tbody>
        </table>
        <h1>Bark parser: release plan</h1>
        <p>
          The bark parser turns <strong>raw barks</strong> into incident reports. This plan covers the <em>2.0</em>{' '}
          release, which replaces <del>one report per bark</del> with <code>one report per squirrel</code>. Read the{' '}
          <a>design doc</a> first.
          <sup>
            <a>[1]</a>
          </sup>
        </p>
        <Alert kind="note">
          <p>The parser now groups barks by squirrel, so one squirrel opens one incident, not twelve.</p>
        </Alert>
        <p>
          <img className="mdd-img mdd-img-photo" src="/tour/dog.webp" alt="" width={420} height={301} loading="lazy" decoding="async" />
        </p>
        <h2>Goals</h2>
        <ul className="mdd-tasks">
          <li>
            <Check checked />
            Group barks by squirrel
          </li>
          <li>
            <Check checked />
            Show the bark count on each incident
          </li>
          <li>
            <Check />
            Close quiet incidents on their own after 30 minutes
          </li>
        </ul>
        <h2>Last week</h2>
        <table>
          <thead>
            <tr>
              <th>Trigger</th>
              <th className="mdd-num">Barks</th>
              <th className="mdd-num">Incidents</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Mail carrier</td>
              <td className="mdd-num">1,240</td>
              <td className="mdd-num">38</td>
            </tr>
            <tr>
              <td>Squirrel</td>
              <td className="mdd-num">610</td>
              <td className="mdd-num">19</td>
            </tr>
          </tbody>
        </table>
        <h2>Rollout</h2>
        <ol>
          <li>Ship to the night shift</li>
          <li>
            Watch the false alarm rate
            <ul>
              <li>Roll back if it passes 5%</li>
            </ul>
          </li>
          <li>
            Release to the whole pack. Press <kbd>Cmd</kbd>+<kbd>R</kbd> in the app to reload the rules.
          </li>
        </ol>
        <blockquote>
          <p>Every dog on call barked at the same squirrel. We need one report, not twelve.</p>
        </blockquote>
        <details>
          <summary>Open questions</summary>
          <p>Should the cat count as a squirrel?</p>
        </details>
        <h3>Migration</h3>
        <CodeBlock>
          <span className="mdd-line pl-del">- report.per_bark(&amp;log)</span>
          <span className="mdd-line pl-ins">+ report.per_squirrel(&amp;log)</span>
        </CodeBlock>
        <hr />
        <div className="mdd-footnotes">
          <ol>
            <li>
              The doc has the report format and the grouping rules. <BackLink />
            </li>
          </ol>
        </div>
      </Page>
    </MddogFrame>
  );
}

// Enough columns that the table runs well past the page edge, so the scroll bar has room to move.
const regionColumns = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'Week total', 'Avg / day', 'vs last week', 'At the door', 'At nothing', 'Loudest'];

const regions: [region: string, numbers: string[], peak: string, zoom: string][] = [
  ['Biscuit', ['41', '38', '52', '47', '44', '96', '103', '421', '60', '+8.2%', '64%', '2', '92 dB'], 'Sat 09:00', 'Mail carrier'],
  ['Pepper', ['22', '19', '25', '24', '30', '58', '61', '239', '34', '+3.5%', '71%', '0', '88 dB'], 'Sun 08:00', 'Squirrel'],
  ['Mochi', ['9', '7', '12', '11', '14', '27', '30', '110', '16', '-1.9%', '55%', '5', '79 dB'], 'Sat 07:00', 'Nothing'],
];

export function WideTable({ scroller }: { scroller?: Ref<HTMLDivElement> }) {
  return (
    <Page>
      <h1>Bark log, week 47</h1>
      <h2>Barks per dog</h2>
      <div ref={scroller} className="mdd-scroll-x">
        <table className="mdd-wide">
          <thead>
            <tr>
              <th>Dog</th>
              {regionColumns.map((d) => (
                <th key={d} className="mdd-num">
                  {d}
                </th>
              ))}
              <th>Peak hour</th>
              <th>Top reason</th>
            </tr>
          </thead>
          <tbody>
            {regions.map(([region, numbers, peak, zoom]) => (
              <tr key={region}>
                <td>{region}</td>
                {numbers.map((n, i) => (
                  <td key={i} className="mdd-num">
                    {n}
                  </td>
                ))}
                <td>{peak}</td>
                <td>{zoom}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Page>
  );
}

const open = '/mddog plan.md';
const ask = 'add a diagram of the rollout under the intro';
const glyphs = ['·', '✢', '✳', '✶', '✻', '✽', '✻', '✶', '✳', '✢'];

type Pane = 'closed' | 'rendering' | 'before' | 'after';
type CcStep = { input: string; chat: number; pane: Pane; spin: number | null; ms: number };

const typing = (text: string, chat: number, pane: Pane): CcStep[] =>
  Array.from({ length: text.length }, (_, i) => ({ input: text.slice(0, i + 1), chat, pane, spin: null, ms: text[i] === ' ' ? 90 : 45 }));

const spinning = (from: number, ms: number, chat: number, pane: Pane): CcStep[] =>
  Array.from({ length: Math.round(ms / 120) }, (_, i) => ({ input: '', chat, pane, spin: from + i, ms: 120 }));

const ccSteps: CcStep[] = [
  { input: '', chat: 0, pane: 'closed', spin: null, ms: 900 },
  ...typing(open, 0, 'closed'),
  { input: open, chat: 0, pane: 'closed', spin: null, ms: 450 },
  { input: '', chat: 1, pane: 'rendering', spin: null, ms: 1300 },
  { input: '', chat: 1, pane: 'before', spin: null, ms: 1100 },
  ...typing(ask, 1, 'before'),
  { input: ask, chat: 1, pane: 'before', spin: null, ms: 450 },
  ...spinning(0, 1900, 2, 'before'),
  ...spinning(16, 1100, 3, 'before'),
  { input: '', chat: 4, pane: 'before', spin: null, ms: 700 },
  { input: '', chat: 4, pane: 'after', spin: null, ms: 600 },
  { input: '', chat: 5, pane: 'after', spin: null, ms: 4200 },
];

const ccDiff = [
  '        5 + ## Rollout',
  '        6 +',
  '        7 + ```mermaid',
  '        8 + flowchart LR',
  '        9 +   night[Night shift] --> ok{False alarms OK?}',
  '       10 +   ok -->|yes| all[Whole pack]',
  '       11 +   ok -->|no| back[Roll back]',
  '       12 + ```',
  '       13 +',
];

function RolloutDiagram() {
  const node = { className: 'mdd-node' };
  const edge = { className: 'mdd-edge', strokeWidth: 1.5, markerEnd: 'url(#mdd-cc-arrow)' };
  const label = { className: 'mdd-node-label', fontSize: 14, textAnchor: 'middle', dominantBaseline: 'central' } as const;
  const note = { className: 'mdd-node-label', fontSize: 12, textAnchor: 'middle', dominantBaseline: 'central' } as const;
  return (
    <div className="mdd-diagram mdd-cc-diagram">
      <svg viewBox="0 0 560 150">
        <defs>
          <marker id="mdd-cc-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
            <path d="M0 0 10 5 0 10z" className="mdd-arrow" />
          </marker>
        </defs>
        <path d="M124 75H174" {...edge} />
        <path d="M324 75C362 75 358 30 394 30" {...edge} />
        <path d="M324 75C362 75 358 120 394 120" {...edge} />
        <rect x="2" y="53" width="122" height="44" rx="6" {...node} />
        <path d="M250 33 322 75 250 117 178 75z" {...node} />
        <rect x="398" y="8" width="150" height="44" rx="6" {...node} />
        <rect x="398" y="98" width="150" height="44" rx="6" {...node} />
        <text x="63" y="75" {...label}>Night shift</text>
        <text x="250" y="75" fontSize={12.5} className="mdd-node-label" textAnchor="middle" dominantBaseline="central">False alarms OK?</text>
        <text x="473" y="30" {...label}>Whole pack</text>
        <text x="473" y="120" {...label}>Roll back</text>
        <text x="366" y="40" {...note}>yes</text>
        <text x="366" y="112" {...note}>no</text>
      </svg>
    </div>
  );
}

function Prompt({ children }: { children: string }) {
  return (
    <div>
      <span className="mdd-cc-prompt">
        <span className="mdd-cc-dim">❯ </span>
        {children}{' '}
      </span>
    </div>
  );
}

/**
 * Claude Code after `/mddog plan.md`, as a 146 x 34 terminal: the chat on the left, the mddog pane on the
 * right, and the prompt box and mode line across the bottom. In a loop, the pane renders plan.md, you ask
 * for a rollout diagram, Claude reads and edits the file, and the pane shows the diagram once it's saved.
 */
export function ClaudeCodePreview({ className }: PreviewProps) {
  const [frame, inView] = useInView<HTMLElement>();
  const { input, chat, pane, spin } = useLoop(ccSteps, 1, inView);
  const suggest = input.startsWith('/') && !input.includes(' ');
  return (
    <MddogFrame ref={frame} label={previewLabels.ClaudeCodePreview} command="claude" className={className} cols={146} rows={34} bar={null}>
      <div className="mdd-cc mdd-mono">
        <div className="mdd-cc-chat">
          <div className="mdd-cc-banner">
            <span className="mdd-cc-logo">{' ▐▛███▜▌\n▝▜█████▛▘\n  ▘▘ ▝▝'}</span>
            <span>
              <span className="mdd-b mdd-bright">Claude Code</span>
              {'\n'}
              <span className="mdd-cc-dim">Opus 5.5 · Claude Max</span>
              {'\n'}
              <span className="mdd-cc-dim">~/goodboy</span>
            </span>
          </div>
          {chat >= 1 && (
            <>
              <div>{' '}</div>
              <Prompt>{open}</Prompt>
              <div>
                <span className="mdd-cc-dim">{'  ⎿  '}</span>Opened plan.md in the mddog pane.
              </div>
            </>
          )}
          {chat >= 2 && (
            <>
              <div>{' '}</div>
              <Prompt>{ask}</Prompt>
            </>
          )}
          {chat >= 3 && (
            <>
              <div>{' '}</div>
              <div>
                <span className="mdd-cc-ok">⏺</span> <span className="mdd-b">Read</span>(plan.md)
              </div>
              <div>
                <span className="mdd-cc-dim">{'  ⎿  '}</span>Read <span className="mdd-b">31</span> lines
              </div>
            </>
          )}
          {chat >= 4 && (
            <>
              <div>{' '}</div>
              <div>
                <span className="mdd-cc-ok">⏺</span> <span className="mdd-b">Update</span>(plan.md)
              </div>
              <div>
                <span className="mdd-cc-dim">{'  ⎿  '}</span>Updated <span className="mdd-b">plan.md</span> with <span className="mdd-b">9</span> additions
              </div>
              {ccDiff.map((line) => (
                <div key={line} className="mdd-cc-ins">
                  {line}
                </div>
              ))}
            </>
          )}
          {chat >= 5 && (
            <>
              <div>{' '}</div>
              <div>⏺ Added a Rollout section with the diagram under the intro.</div>
            </>
          )}
          {spin !== null && (
            <>
              <div>{' '}</div>
              <div className="mdd-cc-spin">
                {glyphs[spin % glyphs.length]} {chat >= 3 ? 'Editing' : 'Thinking'}…{' '}
                <span className="mdd-cc-dim">({Math.floor((spin * 120) / 1000) + 1}s · esc to interrupt)</span>
              </div>
            </>
          )}
        </div>
        {pane !== 'closed' && (
          <div className="mdd-cc-pane">
            <div className="mdd-cc-close">✕ </div>
            {pane === 'rendering' ? (
              <div className="mdd-cc-dim">Rendering plan.md…</div>
            ) : (
              <div className="mdd-cc-page">
                <Page>
                  <h1>Bark parser: release plan</h1>
                  <p>The bark parser turns raw barks into incident reports. This plan covers the 2.0 release.</p>
                  {pane === 'after' && (
                    <>
                      <h2>Rollout</h2>
                      <RolloutDiagram />
                    </>
                  )}
                  <Alert kind="note">
                    <p>The parser now groups barks by squirrel, so one squirrel opens one incident, not twelve.</p>
                  </Alert>
                  <h2>Goals</h2>
                  <ul className="mdd-tasks">
                    <li>
                      <Check checked />
                      Group barks by squirrel
                    </li>
                    <li>
                      <Check checked />
                      Show the bark count on each incident
                    </li>
                    <li>
                      <Check />
                      Close quiet incidents on their own after 30 minutes
                    </li>
                  </ul>
                </Page>
              </div>
            )}
          </div>
        )}
        <div className="mdd-cc-input">
          <div className="mdd-cc-rule" />
          <div>
            ❯ {input}
            <span className="mdd-vim-cursor"> </span>
          </div>
          <div className="mdd-cc-rule" />
          {suggest ? (
            <div>
              <span className="mdd-cc-suggest">{'  /mddog'}</span>
              <span className="mdd-cc-dim">{'          View a Markdown file with mddog in a pane'}</span>
            </div>
          ) : (
            <div>
              <span className="mdd-cc-mode">{'  ⏵⏵ auto mode on '}</span>
              <span className="mdd-cc-dim">(shift+tab to cycle)</span>
            </div>
          )}
        </div>
      </div>
    </MddogFrame>
  );
}
