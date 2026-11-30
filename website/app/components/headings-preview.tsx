import { MddogFrame, Page, StatusBar } from '@/components/mddog-frame';
import { previewLabels } from '@/components/mddog-preview-labels';
import { cn } from '@/lib/cn';

const COLS = 36;
const ROWS = 13;

const glowRows: [kind: 'h1' | 'h' | null, text: string][] = [
  [null, ''],
  ['h1', ' This is heading 1 '],
  [null, ''],
  ['h', '## This is heading 2'],
  [null, ''],
  ['h', '### This is heading 3'],
];

export function HeadingsPreview({ className }: { className?: string }) {
  return (
    <div role="group" aria-label={previewLabels.HeadingsPreview} className={cn('mdd-pair', className)}>
      <MddogFrame label="glow" command="glow headings.md" cols={COLS} rows={ROWS} bar={null}>
        <div className="mdd-glow mdd-mono">
          {Array.from({ length: ROWS }, (_, i) => glowRows[i] ?? [null, '']).map(([kind, text], i) => (
            <div key={i}>{kind && <span className={`mdd-glow-${kind}`}>{text}</span>}</div>
          ))}
        </div>
      </MddogFrame>
      <MddogFrame label="mddog" command="mdd headings.md" cols={COLS} rows={ROWS} bar={<StatusBar left="headings.md" hints={[['?', 'help']]} />}>
        <Page>
          <h1>This is heading 1</h1>
          <h2>This is heading 2</h2>
          <h3>This is heading 3</h3>
        </Page>
      </MddogFrame>
    </div>
  );
}
