import { HomeLayout } from 'fumadocs-ui/layouts/home';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { GitHubMark, ObsidianMark } from '@/components/brand-icons';
import { ClickDemo, FilePickerDemo, HeroField, LinkLabelsDemo, PACE, SearchDemo, ThemesDemo, TourWindow } from '@/components/home-demos';
import { ReloadPreview } from '@/components/reload-preview';
import { cn } from '@/lib/cn';
import { homeOptions } from '@/lib/layout.shared';
import { gitConfig } from '@/lib/shared';
import type { Route } from './+types/home';
import './home.css';

const description = "Read Markdown in your terminal like it's on GitHub or Obsidian. mddog renders real fonts, tables, diagrams, math, and images.";
const repoUrl = `https://github.com/${gitConfig.user}/${gitConfig.repo}`;

const terminals = [
  { name: 'Ghostty', logo: '/terminals/ghostty.webp' },
  { name: 'iTerm2', logo: '/terminals/iterm2.webp' },
  { name: 'kitty', logo: '/terminals/kitty.svg' },
  { name: 'Konsole', logo: '/terminals/konsole.svg' },
  { name: 'WezTerm', logo: '/terminals/wezterm.svg' },
  { name: 'Rex', logo: '/terminals/rex.webp' },
];

export async function loader() {
  const stars = await fetch(`https://api.github.com/repos/${gitConfig.user}/${gitConfig.repo}`, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'mddog-website-build' },
      signal: AbortSignal.timeout(5000),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((repo: { stargazers_count?: number } | null) => repo?.stargazers_count ?? null)
      .catch(() => null);
  return { stars };
}

export function meta() {
  return [{ title: 'mddog' }, { name: 'description', content: description }];
}

export default function Home({ loaderData }: Route.ComponentProps) {
  const { stars } = loaderData;
  return (
    <div className="lp">
      <HomeLayout {...homeOptions()} nav={{ ...homeOptions().nav, transparentMode: 'always' }}>
        <Hero stars={stars} />
        <Tour />
        <Features />
        <Themes />
        <Closing stars={stars} />
      </HomeLayout>
      <Footer />
    </div>
  );
}

function StarIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden>
      <path d="M8 1.8l1.9 3.9 4.3.6-3.1 3 .7 4.3L8 11.6l-3.8 2 .7-4.3-3.1-3 4.3-.6z" />
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 8h10M9 4l4 4-4 4" />
    </svg>
  );
}

function Tile({ children, className }: { children: ReactNode; className: string }) {
  return (
    <span className={cn('lp-tile', className)} aria-hidden>
      {children}
    </span>
  );
}

const starCount = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });

function GitHubPill({ stars }: { stars?: number | null }) {
  return (
    <a className="lp-pill lp-pill-soft" href={repoUrl}>
      <GitHubMark />
      GitHub
      {stars != null && (
        <>
          <span className="lp-pill-sep" aria-hidden />
          <span className="lp-stars">
            <StarIcon />
            <span className="lp-count">
              <span className="lp-sr">, </span>
              {starCount.format(stars)}
              <span className="lp-sr"> stars</span>
            </span>
          </span>
        </>
      )}
    </a>
  );
}

function Hero({ stars }: { stars: number | null }) {
  return (
    <section className="lp-hero lp-wrap" aria-labelledby="lp-title">
      <HeroField />
      <img className="lp-hero-logo" src="/logo.webp" width={496} height={320} alt="The mddog dog, wearing glasses and reading a book" fetchPriority="high" />
      <h1 id="lp-title" className="lp-display">
        Read <span className="lp-hue-md">Markdown</span> <br className="lp-br-m" />
        in your <br className="lp-br-d" />
        <span className="lp-hue-term">terminal</span> <br className="lp-br-m" />
        like it's on <br className="lp-br-d" />
        <span className="lp-nw">
          <Tile className="lp-tile-gh">
            <GitHubMark />
          </Tile>
          GitHub
        </span>{' '}
        <br className="lp-br-m" />
        or{' '}
        <span className="lp-nw">
          <Tile className="lp-tile-ob">
            <ObsidianMark />
          </Tile>
          Obsidian
        </span>
      </h1>
      <div className="lp-actions">
        <Link className="lp-pill lp-pill-cta" to="/docs">
          Quick start
          <ArrowIcon />
        </Link>
        <GitHubPill stars={stars} />
      </div>
    </section>
  );
}

function Tour() {
  return (
    <section className="lp-tour-section" aria-labelledby="lp-tour-title">
      <h2 id="lp-tour-title" className="lp-sr">
        What mddog renders
      </h2>
      <TourWindow />
    </section>
  );
}

function SectionHead({ id, title, body }: { id: string; title: ReactNode; body?: ReactNode }) {
  return (
    <div className="lp-head">
      <h2 id={id} className="lp-h2">
        {title}
      </h2>
      {body && <p>{body}</p>}
    </div>
  );
}

function Card({ title, href, body, className, children }: { title: string; href: string; body: ReactNode; className: string; children: ReactNode }) {
  return (
    <article className={cn('lp-card', className)}>
      <div className="lp-card-text">
        <h3>
          <Link to={href}>{title}</Link>
        </h3>
        <p>{body}</p>
      </div>
      <div className="lp-card-demo">{children}</div>
    </article>
  );
}

function Features() {
  return (
    <section id="features" className="lp-section lp-wrap" aria-labelledby="lp-features-title">
      <SectionHead
        id="lp-features-title"
        title={
          <>
            <span className="lp-grey">TUI</span> with powerful <span className="lp-grey">GUI-like</span> features
          </>
        }
      />
      <div className="lp-cards">
        <Card
          title="File list"
          href="/docs/file-list"
          className="lp-card-picker"
          body="Find any Markdown file, with a preview."
        >
          <FilePickerDemo />
        </Card>
        <Card
          title="Live reload"
          href="/docs/reload-and-edit"
          className="lp-card-reload"
          body="See your changes the moment you save."
        >
          <ReloadPreview className="lp-reload" pace={PACE} />
        </Card>
        <Card
          title="Mouse support"
          href="/docs/mouse"
          className="lp-card-click"
          body="Click buttons and links and select text like you would on GitHub."
        >
          <ClickDemo />
        </Card>
        <Card
          title="Find in page"
          href="/docs/find"
          className="lp-card-search"
          body="Find text anywhere in your document."
        >
          <SearchDemo />
        </Card>
        <Card
          title="Keyboard-first"
          href="/docs/keys"
          className="lp-card-labels"
          body="Click links and buttons without your mouse, Vimium-style."
        >
          <LinkLabelsDemo />
        </Card>
      </div>
      <div className="lp-more">
        <Link className="lp-pill lp-pill-soft lp-pill-sm" to="/docs/markdown">
          View all features
          <ArrowIcon />
        </Link>
      </div>
    </section>
  );
}

function Themes() {
  return (
    <section id="themes" className="lp-band" aria-labelledby="lp-themes-title">
      <div className="lp-wrap">
        <SectionHead
          id="lp-themes-title"
          title={
            <>
              Highly customizable <span className="lp-grey">themes</span>
            </>
          }
        />
        <div className="lp-themes-frame">
          <ThemesDemo />
        </div>
        <div className="lp-more">
          <Link className="lp-pill lp-pill-soft lp-pill-sm" to="/docs/themes">
            Configure your theme
            <ArrowIcon />
          </Link>
        </div>
      </div>
    </section>
  );
}

function Closing({ stars }: { stars: number | null }) {
  const left = terminals.slice(0, 3);
  const right = terminals.slice(3);
  const cluster = (list: typeof terminals, side: string) => (
    <div className={cn('lp-cluster', side)} aria-hidden>
      {list.map((t) => (
        <span
          key={t.name}
          className="lp-app"
          onClick={(e) => {
            const el = e.currentTarget;
            el.classList.remove('lp-app-flash');
            void el.offsetWidth;
            el.classList.add('lp-app-flash');
          }}
          onAnimationEnd={(e) => e.currentTarget.classList.remove('lp-app-flash')}
        >
          <img src={t.logo.replace(/\.\w+$/, '-gray.svg')} width={88} height={88} alt="" loading="lazy" />
          <img className="lp-app-color" src={t.logo} width={88} height={88} alt="" loading="lazy" />
        </span>
      ))}
    </div>
  );
  return (
    <section className="lp-closing lp-wrap" aria-labelledby="lp-closing-title">
      {cluster(left, 'lp-cluster-left')}
      <div className="lp-closing-body">
        <h2 id="lp-closing-title" className="lp-display lp-closing-title">
          The last <span className="lp-grey">terminal</span> <span className="lp-grey">Markdown viewer</span> you need.
        </h2>
        <div className="lp-actions">
          <Link className="lp-pill lp-pill-cta" to="/docs">
            Quick start
            <ArrowIcon />
          </Link>
          <GitHubPill stars={stars} />
        </div>
      </div>
      {cluster(right, 'lp-cluster-right')}
    </section>
  );
}

const footLinks = [
  { text: 'Quick start', to: '/docs' },
  { text: 'GitHub', to: repoUrl },
  { text: 'Releases', to: `${repoUrl}/releases` },
];

function Footer() {
  return (
    <footer className="lp-footer lp-wrap">
      <nav className="lp-foot-links" aria-label="Footer">
        {footLinks.map((l) =>
          l.to.startsWith('/') ? (
            <Link key={l.text} to={l.to}>
              {l.text}
            </Link>
          ) : (
            <a key={l.text} href={l.to}>
              {l.text}
            </a>
          ),
        )}
      </nav>
      <div className="lp-foot-mark">
        <div className="lp-foot-type">
          <span className="lp-foot-word" aria-hidden>
            md<span>dog</span>
          </span>
          <p className="lp-fine">
            Logo by <a href="https://instagram.com/daymelon">daymelon</a>
          </p>
        </div>
        <img src="/logo.webp" width={496} height={320} alt="The mddog dog, wearing glasses and reading a book" loading="lazy" />
      </div>
    </footer>
  );
}
