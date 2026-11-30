import { Alert, MddogFrame, Page, StatusBar, useInView, useLoop } from '@/components/mddog-frame';
import { previewLabels } from '@/components/mddog-preview-labels';
import { cn } from '@/lib/cn';
import { useEffect, useState } from 'react';

/*
 * Live reload, as two terminal windows side by side: Neovim on the left types a new warning and
 * saves it with :w, and mddog on the right shows the warning as soon as the file is written. Then it
 * waits and starts again.
 */

const VIM_COLS = 34;
const MDD_COLS = 56;
const MDD_ROWS = 15;

const fileLines: string[] = [];

const newText = '> [!WARNING]\n> No deploys during walkies';

const written = (() => {
  const lines = [...fileLines, ...newText.split('\n')];
  const bytes = lines.reduce((n, line) => n + line.length + 1, 0);
  return `"plan.md" ${lines.length}L, ${bytes}B written`;
})();

type Frame = { typed: number | null; cmd: string; insert: boolean; saved: boolean };

type Step = Frame & { ms: number };

const steps: Step[] = [
  { typed: null, cmd: '', insert: false, saved: false, ms: 900 },
  { typed: 0, cmd: '', insert: true, saved: false, ms: 400 },
  ...Array.from({ length: newText.length }, (_, i) => ({
    typed: i + 1,
    cmd: '',
    insert: true,
    saved: false,
    ms: newText[i] === '\n' ? 220 : newText[i] === ' ' ? 90 : 50,
  })),
  { typed: newText.length, cmd: '', insert: false, saved: false, ms: 500 },
  { typed: newText.length, cmd: ':', insert: false, saved: false, ms: 180 },
  { typed: newText.length, cmd: ':w', insert: false, saved: false, ms: 350 },
  { typed: newText.length, cmd: written, insert: false, saved: true, ms: 3800 },
];

function Cursor({ children = ' ', bar }: { children?: string; bar?: boolean }) {
  return <span className={cn('mdd-vim-cursor', bar && 'mdd-nvim-bar')}>{children}</span>;
}

function Highlight({ line }: { line: string }) {
  const heading = line.match(/^(#+ )(.*)$/);
  if (heading)
    return (
      <span className="mdd-nvim-h">
        <span className="mdd-nvim-mark">{heading[1]}</span>
        {heading[2]}
      </span>
    );
  const item = line.match(/^(- |\d+\. |> )(.*)$/);
  if (item)
    return (
      <>
        <span className="mdd-nvim-mark">{item[1]}</span>
        {item[2]}
      </>
    );
  return <>{line}</>;
}

function Nvim({ typed, cmd, insert }: Frame) {
  const onCmdLine = cmd.startsWith(':');
  const lines = typed === null ? [''] : [...fileLines, ...newText.slice(0, typed).split('\n')];
  const current = lines.length - 1;
  const col = typed === null ? 1 : Math.max(1, lines[current].length + (insert ? 1 : 0));
  return (
    <div className="mdd-nvim mdd-mono">
      <div className="mdd-nvim-buffer">
        {lines.map((line, i) => {
          const here = i === current && !onCmdLine;
          return (
            <div key={i} className={cn(here && 'mdd-nvim-current')}>
              <span className="mdd-nvim-nr">{String(i + 1).padStart(3)} </span>
              {here && typed !== null ? (
                insert ? (
                  <>
                    <Highlight line={line} />
                    <Cursor bar />
                  </>
                ) : (
                  <>
                    <Highlight line={line.slice(0, -1)} />
                    <Cursor>{line.slice(-1) || ' '}</Cursor>
                  </>
                )
              ) : (
                <Highlight line={line} />
              )}
            </div>
          );
        })}
      </div>
      <div className="mdd-nvim-status">
        <span className={cn('mdd-nvim-mode', insert && 'mdd-nvim-insert')}>{insert ? ' INSERT ' : ' NORMAL '}</span>
        <span className="mdd-nvim-file"> plan.md </span>
        <span className="mdd-nvim-pos">
          {lines.length}:{col}{' '}
        </span>
      </div>
      <div>
        {cmd}
        {onCmdLine && <Cursor />}
      </div>
    </div>
  );
}

function Preview({ saved }: Frame) {
  return (
    <Page>
      {saved && (
        <Alert kind="warning">
          <p>No deploys during walkies</p>
        </Alert>
      )}
    </Page>
  );
}

function useStacked() {
  const [stacked, setStacked] = useState(false);
  useEffect(() => {
    const query = window.matchMedia('(width < 640px)');
    const read = () => setStacked(query.matches);
    read();
    query.addEventListener('change', read);
    return () => query.removeEventListener('change', read);
  }, []);
  return stacked;
}

export function ReloadPreview({ className, pace }: { className?: string; pace?: number }) {
  const compact = useStacked();
  const rows = compact ? 8 : MDD_ROWS;
  const [group, inView] = useInView<HTMLDivElement>();
  const frame = useLoop(steps, pace, inView);
  return (
    <div ref={group} role="group" aria-label={previewLabels.ReloadPreview} className={cn('mdd-reload', compact && 'mdd-reload-compact', className)} data-saved={frame.saved || undefined}>
      <MddogFrame label="Neovim typing a new warning into plan.md and saving it" command="nvim plan.md" cols={VIM_COLS} rows={compact ? rows : null} bar={null}>
        <Nvim {...frame} />
      </MddogFrame>
      <MddogFrame
        label="mddog showing plan.md, which reloads when Neovim saves it"
        command="mdd plan.md"
        cols={compact ? VIM_COLS : MDD_COLS}
        rows={rows}
        bar={<StatusBar left="plan.md" hints={[['?', 'help']]} pos="100%" />}
      >
        <Preview {...frame} />
      </MddogFrame>
    </div>
  );
}
