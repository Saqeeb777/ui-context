import { useEffect, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  Bug,
  Check,
  Copy,
  FileText,
  FolderArchive,
  GitPullRequest,
  Github,
  Heart,
  ShieldCheck,
  Terminal,
} from 'lucide-react';

const DOWNLOAD_URL = '/downloads/ui-context-inspector-v0.1.0.zip';
const GITHUB_URL = 'https://github.com/Saqeeb777/ui-context';
const GITHUB_CONTRIBUTING_URL = `${GITHUB_URL}/blob/main/docs/CONTRIBUTING.md`;
const GITHUB_ISSUES_URL = `${GITHUB_URL}/issues/new/choose`;
const GITHUB_SECURITY_URL = `${GITHUB_URL}/blob/main/docs/SECURITY.md`;
const GITHUB_CONDUCT_URL = `${GITHUB_URL}/blob/main/CODE_OF_CONDUCT.md`;

function BrandMark({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true" fill="none">
      <rect width="32" height="32" rx="7" fill="#ededed" />
      <g stroke="#050505" strokeWidth="1.8" strokeLinecap="round">
        <path d="M7 12.5V9.5A2.5 2.5 0 0 1 9.5 7h3" />
        <path d="M19.5 7h3A2.5 2.5 0 0 1 25 9.5v3" />
        <path d="M25 19.5v3a2.5 2.5 0 0 1-2.5 2.5h-3" />
        <path d="M12.5 25h-3A2.5 2.5 0 0 1 7 22.5v-3" />
      </g>
      <path
        d="M13 10.8 21.6 14.4l-3.8 1.9 2.2 4.1-1.8 1-2.2-4.1L13.1 20z"
        fill="#050505"
      />
    </svg>
  );
}

const INSPECTABLE_ELEMENTS = [
  {
    id: 'button',
    label: 'Export Context',
    selector: 'button.export-trigger',
    component: '<ToolbarAction />',
    file: 'src/components/ToolbarAction.tsx:42',
    dimensions: '132 × 36px',
    margin: '0px',
    padding: '8px 16px',
    styles: 'inline-flex · items-center · rounded-lg · bg-neutral-100 · text-neutral-950',
    font: 'Inter · 13px / 18px · 500',
    a11y: 'role="button" · contrast 18.2:1 (AAA)',
  },
  {
    id: 'badge',
    label: 'DOM · 14 nodes',
    selector: 'span.node-count',
    component: '<StatusPill count={14} />',
    file: 'src/components/StatusPill.tsx:19',
    dimensions: '108 × 24px',
    margin: '0 8px 0 0',
    padding: '4px 10px',
    styles: 'inline-flex · rounded-full · border-white/20 · bg-white/[0.06]',
    font: 'JetBrains Mono · 11px / 16px · 500',
    a11y: 'aria-label="14 DOM nodes" · contrast 13.4:1 (AAA)',
  },
  {
    id: 'layout',
    label: 'Flex container · gap 12px',
    selector: 'div.panel-grid',
    component: '<LayoutCard gap={12} />',
    file: 'src/components/LayoutCard.tsx:67',
    dimensions: '280 × 56px',
    margin: '12px 0 0',
    padding: '10px 14px',
    styles: 'flex · items-center · justify-between · gap-3 · rounded-md · bg-white/[0.04]',
    font: 'JetBrains Mono · 11px / 16px · 400',
    a11y: 'role="region" · contrast 15.1:1 (AAA)',
  },
] as const;

const SHORTCUTS = [
  { keys: 'Alt + I', action: 'Toggle inspector overlay on any page' },
  { keys: 'Click', action: 'Lock or unlock the hovered element' },
  { keys: 'Shift + Click', action: 'Attach a numbered review note' },
  { keys: '↑ / ↓', action: 'Walk up to parent or down to child' },
  { keys: 'Esc', action: 'Exit active mode or clear selection' },
];

const IDE_PROTOCOLS = [
  { id: 'cursor', label: 'Cursor', uri: 'cursor://file/src/components/CheckoutButton.tsx:42' },
  { id: 'vscode', label: 'VS Code', uri: 'vscode://file/src/components/CheckoutButton.tsx:42' },
  { id: 'windsurf', label: 'Windsurf', uri: 'windsurf://file/src/components/CheckoutButton.tsx:42' },
  { id: 'zed', label: 'Zed', uri: 'zed://file/src/components/CheckoutButton.tsx:42' },
] as const;

const CAPABILITIES = [
  {
    index: '01',
    title: 'Component hierarchy & IDE deep links',
    tag: 'Framework bridge',
    description:
      'Reads React Fiber and Vue component internals through a main-world bridge to surface component names, props, and exact file:line locations — then jumps straight into your editor.',
    meta: ['React / Vue', 'vscode:// cursor:// zed://'],
  },
  {
    index: '02',
    title: 'Numbered review notes',
    tag: 'Annotate & snap',
    description:
      'Shift+Click any element to attach numbered notes — fix, layout, style, or a11y — and cropped region screenshots that travel with your export.',
    meta: ['Numbered notes', 'Region captures'],
  },
  {
    index: '03',
    title: 'Box model & overflow checks',
    tag: 'Layout doctor',
    description:
      'Flags z-index static traps, sticky overflow blockers, and horizontal overflow in real time, so broken layouts announce themselves before you ship.',
    meta: ['Computed spacing', 'Overflow flags'],
  },
  {
    index: '04',
    title: 'Contrast, ARIA & assets',
    tag: 'A11y & tokens',
    description:
      'Checks interactive roles, contrast ratios, SVG and image dimensions, and resolved CSS custom properties — all in a single inspector pass.',
    meta: ['WCAG contrast', 'Resolved tokens'],
  },
  {
    index: '05',
    title: 'Zero telemetry',
    tag: 'Local first',
    description:
      'Uses only activeTab, storage, and downloads permissions. No accounts, no analytics, no cloud sync, no external API calls. Everything stays on your machine.',
    meta: ['Manifest V3', 'No network calls'],
  },
];

const MARQUEE_ITEMS = [
  'Computed styles',
  'Box model',
  'React Fiber',
  'Vue internals',
  'IDE deep links',
  'Contrast checks',
  'Region snapshots',
  'AI-ready Markdown',
  'Zero telemetry',
];

export default function App() {
  const [selectedId, setSelectedId] =
    useState<(typeof INSPECTABLE_ELEMENTS)[number]['id']>('button');
  const [outputMode, setOutputMode] = useState<'hud' | 'markdown'>('hud');
  const [copiedMarkdown, setCopiedMarkdown] = useState(false);
  const [copiedExtUrl, setCopiedExtUrl] = useState(false);
  const [copiedUri, setCopiedUri] = useState(false);
  const [activeIde, setActiveIde] = useState<(typeof IDE_PROTOCOLS)[number]['id']>('cursor');
  const heroRef = useRef<HTMLElement | null>(null);

  const activeEl =
    INSPECTABLE_ELEMENTS.find((el) => el.id === selectedId) ?? INSPECTABLE_ELEMENTS[0];

  const activeProtocol = IDE_PROTOCOLS.find((i) => i.id === activeIde) ?? IDE_PROTOCOLS[0];

  const markdownSnippet = `## ${activeEl.component}
- **Selector:** \`${activeEl.selector}\`
- **Source:** \`${activeEl.file}\`
- **Box:** ${activeEl.dimensions} (pad \`${activeEl.padding}\`)
- **Styles:** \`${activeEl.styles}\`
- **A11y:** ${activeEl.a11y}`;

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -8% 0px' },
    );

    document.querySelectorAll('[data-reveal]').forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const handleHeroMove = (e: React.MouseEvent<HTMLElement>) => {
    const el = heroRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${e.clientX - rect.left}px`);
    el.style.setProperty('--my', `${e.clientY - rect.top}px`);
  };

  const copyWithFeedback = async (
    text: string,
    setter: React.Dispatch<React.SetStateAction<boolean>>,
  ) => {
    try {
      await navigator.clipboard.writeText(text);
      setter(true);
      setTimeout(() => setter(false), 1800);
    } catch {
      // Ignore clipboard errors
    }
  };

  return (
    <div className="relative min-h-screen bg-[#050505] font-sans text-neutral-200 antialiased">
      {/* Cinematic overlays */}
      <div className="film-grain" aria-hidden="true" />
      <div className="vignette" aria-hidden="true" />

      {/* Top Navigation */}
      <header className="fixed inset-x-0 top-0 z-50 border-b border-white/[0.08] bg-[#050505]/70 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1400px] items-center justify-between px-6 lg:px-10">
          <a href="#top" className="group flex items-center gap-3">
            <span className="flex flex-col leading-none">
              <span className="text-sm font-semibold tracking-tight text-neutral-50">
                UI Context Inspector
              </span>
              <span className="mt-1 font-mono text-[9px] uppercase tracking-[0.22em] text-neutral-500">
                Inspect · Export · Ship
              </span>
            </span>
            <span className="hidden border border-white/10 px-1.5 py-0.5 font-mono text-[10px] text-neutral-500 sm:inline-block">
              v0.1.0
            </span>
          </a>

          <nav className="flex items-center gap-4 sm:gap-6">
            <a
              href="#capabilities"
              className="hidden font-mono text-[11px] uppercase tracking-[0.18em] text-neutral-400 transition-colors hover:text-neutral-100 sm:inline"
            >
              Capabilities
            </a>
            <a
              href="#install"
              className="hidden font-mono text-[11px] uppercase tracking-[0.18em] text-neutral-400 transition-colors hover:text-neutral-100 sm:inline"
            >
              Install
            </a>
            <a
              href="#shortcuts"
              className="hidden font-mono text-[11px] uppercase tracking-[0.18em] text-neutral-400 transition-colors hover:text-neutral-100 md:inline"
            >
              Controls
            </a>
            <a
              href="#open-source"
              className="hidden font-mono text-[11px] uppercase tracking-[0.18em] text-neutral-400 transition-colors hover:text-neutral-100 lg:inline"
            >
              Open source
            </a>
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="UI Context Inspector on GitHub"
              className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.18em] text-neutral-400 transition-colors hover:text-neutral-100"
            >
              <Github className="h-3.5 w-3.5" />
              <span className="hidden md:inline">GitHub</span>
            </a>
            <a
              href={DOWNLOAD_URL}
              download="ui-context-inspector-v0.1.0.zip"
              className="group inline-flex items-center gap-2 bg-neutral-100 px-4 py-2 text-xs font-medium text-neutral-950 transition-colors hover:bg-white"
            >
              <ArrowDownToLine className="h-3.5 w-3.5" />
              Download
            </a>
          </nav>
        </div>
      </header>

      <main>
        {/* ============ HERO ============ */}
        <section
          id="top"
          ref={heroRef}
          onMouseMove={handleHeroMove}
          className="relative overflow-hidden border-b border-white/[0.08] pt-16"
        >
          <div className="glow-top pointer-events-none absolute inset-0" aria-hidden="true" />
          <div className="hero-grid pointer-events-none absolute inset-0" aria-hidden="true" />
          <div className="hero-spotlight" aria-hidden="true" />

          <div className="relative mx-auto max-w-[1400px] px-6 pb-20 pt-10 lg:px-10 lg:pb-28">
            {/* Film credits strip */}
            <div
              data-reveal
              className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-5 font-mono text-[10px] uppercase tracking-[0.24em] text-neutral-500"
            >
              <span>Chrome extension — Manifest V3</span>
              <span className="hidden sm:inline">Local-first / Zero telemetry</span>
              <span>Reel 01 — 2026</span>
            </div>

            {/* Headline block */}
            <div className="grid gap-10 pt-14 lg:grid-cols-12 lg:gap-8 lg:pt-20">
              <div className="lg:col-span-8">
                <div
                  data-reveal
                  className="mb-8 inline-flex items-center gap-2.5 font-mono text-[11px] uppercase tracking-[0.2em] text-neutral-400"
                >
                  <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-neutral-100" />
                  Point. Click. Export.
                </div>

                <h1
                  data-reveal
                  style={{ '--reveal-delay': '90ms' } as React.CSSProperties}
                  className="text-balance text-[clamp(3rem,8.2vw,7rem)] font-semibold leading-[0.92] tracking-[-0.045em] text-neutral-50"
                >
                  See the interface,
                  <br />
                  <span className="font-serif text-[1.06em] font-normal italic tracking-[-0.02em] text-neutral-400">
                    not the guesswork.
                  </span>
                </h1>
              </div>

              <div className="flex flex-col justify-end lg:col-span-4">
                <div
                  data-reveal
                  style={{ '--reveal-delay': '180ms' } as React.CSSProperties}
                  className="border-l border-white/15 pl-5"
                >
                  <p className="max-w-md text-[15px] leading-relaxed text-neutral-400">
                    Stop describing UI bugs in paragraphs. Inspect computed styles, box-model
                    spacing, and React or Vue source files — then paste structured Markdown
                    straight into Cursor or Claude.
                  </p>
                  <div className="mt-7 flex flex-wrap items-center gap-3">
                    <a
                      href={DOWNLOAD_URL}
                      download="ui-context-inspector-v0.1.0.zip"
                      className="group inline-flex items-center gap-2.5 bg-neutral-100 px-5 py-3 text-sm font-medium text-neutral-950 transition-colors hover:bg-white"
                    >
                      <ArrowDownToLine className="h-4 w-4" />
                      Download extension
                      <span className="ml-1 font-mono text-[10px] uppercase tracking-wider text-neutral-500">
                        .zip · 360 KB
                      </span>
                    </a>
                    <a
                      href="#install"
                      className="inline-flex items-center gap-2 border border-white/15 px-5 py-3 text-sm font-medium text-neutral-200 transition-colors hover:border-white/35 hover:bg-white/[0.04]"
                    >
                      <Terminal className="h-4 w-4 text-neutral-400" />
                      Load unpacked
                    </a>
                    <a
                      href={GITHUB_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 border border-white/15 px-5 py-3 text-sm font-medium text-neutral-200 transition-colors hover:border-white/35 hover:bg-white/[0.04]"
                    >
                      <Github className="h-4 w-4 text-neutral-400" />
                      View on GitHub
                    </a>
                  </div>
                </div>
              </div>
            </div>

            {/* ============ LIVE INSPECTOR FRAME ============ */}
            <div
              data-reveal
              style={{ '--reveal-delay': '120ms' } as React.CSSProperties}
              className="relative mt-16 lg:mt-24"
            >
              {/* Frame caption */}
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.24em] text-neutral-500">
                <span>Frame 001 — Live inspector</span>
                <span className="text-neutral-400">Click any element in the canvas</span>
              </div>

              {/* Corner registration marks */}
              <span className="corner-mark -left-2 -top-2 border-l border-t" aria-hidden="true" />
              <span className="corner-mark -right-2 -top-2 border-r border-t" aria-hidden="true" />
              <span className="corner-mark -bottom-2 -left-2 border-b border-l" aria-hidden="true" />
              <span className="corner-mark -bottom-2 -right-2 border-b border-r" aria-hidden="true" />

              <div className="inspector-frame relative overflow-hidden">
                {/* Window chrome */}
                <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] px-5 py-3">
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1.5" aria-hidden="true">
                      <span className="h-2 w-2 rounded-full bg-white/40" />
                      <span className="h-2 w-2 rounded-full bg-white/20" />
                      <span className="h-2 w-2 rounded-full bg-white/10" />
                    </div>
                    <div className="hidden items-center gap-2 border border-white/[0.08] bg-white/[0.02] px-3 py-1 font-mono text-[10px] text-neutral-500 sm:flex">
                      <span className="text-neutral-600">https://</span>
                      acme.studio/checkout
                    </div>
                  </div>
                  <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-neutral-400">
                    <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-neutral-100" />
                    Inspecting
                  </div>
                </div>

                <div className="grid lg:grid-cols-12">
                  {/* Mock app canvas */}
                  <div className="relative border-b border-white/[0.08] bg-[#0a0a0a] p-6 sm:p-9 lg:col-span-7 lg:border-b-0 lg:border-r">
                    <div
                      className="pointer-events-none absolute inset-0 opacity-40"
                      aria-hidden="true"
                      style={{
                        backgroundImage:
                          'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.14) 1px, transparent 0)',
                        backgroundSize: '22px 22px',
                        maskImage: 'radial-gradient(ellipse at 50% 40%, black, transparent 75%)',
                        WebkitMaskImage:
                          'radial-gradient(ellipse at 50% 40%, black, transparent 75%)',
                      }}
                    />

                    <div className="relative mx-auto max-w-md">
                      {/* Mock site header */}
                      <div className="mb-6 flex items-center justify-between border-b border-white/[0.07] pb-4">
                        <span className="text-[11px] font-semibold uppercase tracking-[0.28em] text-neutral-300">
                          Acme / Studio
                        </span>
                        <div className="flex items-center gap-4 font-mono text-[10px] uppercase tracking-wider text-neutral-500">
                          <span>Shop</span>
                          <span>Cart (2)</span>
                          <span className="h-6 w-6 rounded-full border border-white/15 bg-white/[0.05]" />
                        </div>
                      </div>

                      {/* Mock card */}
                      <div className="border border-white/[0.09] bg-[#0d0d0d] p-6 sm:p-7">
                        <div className="flex items-start justify-between gap-4">
                          <div>
                            <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-neutral-500">
                              Order summary
                            </div>
                            <h2 className="mt-2 text-3xl font-medium tracking-tight text-neutral-100">
                              Checkout
                            </h2>
                          </div>

                          <button
                            type="button"
                            onClick={() => setSelectedId('badge')}
                            data-active={selectedId === 'badge'}
                            aria-pressed={selectedId === 'badge'}
                            className={`hud-target shrink-0 rounded-full border px-2.5 py-1 font-mono text-[10px] transition-colors ${
                              selectedId === 'badge'
                                ? 'border-neutral-100 bg-white/[0.1] text-neutral-50'
                                : 'border-white/15 bg-white/[0.04] text-neutral-400 hover:border-white/35 hover:text-neutral-200'
                            }`}
                          >
                            DOM · 14 nodes
                          </button>
                        </div>

                        <div className="mt-6 space-y-2.5 border-t border-white/[0.07] pt-5 font-mono text-[11px] text-neutral-400">
                          <div className="flex items-center justify-between">
                            <span>Pro license × 1</span>
                            <span className="text-neutral-300">$48.00</span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span>Priority support</span>
                            <span className="text-neutral-300">$12.00</span>
                          </div>
                          <div className="flex items-center justify-between border-t border-white/[0.07] pt-3 text-neutral-100">
                            <span>Total</span>
                            <span>$60.00</span>
                          </div>
                        </div>

                        <div className="mt-7">
                          <button
                            type="button"
                            onClick={() => setSelectedId('layout')}
                            data-active={selectedId === 'layout'}
                            aria-pressed={selectedId === 'layout'}
                            className={`hud-target flex w-full items-center justify-between gap-4 rounded-md border border-dashed px-4 py-3 text-left font-mono text-[11px] transition-colors ${
                              selectedId === 'layout'
                                ? 'border-neutral-100 bg-white/[0.08] text-neutral-50'
                                : 'border-white/15 bg-white/[0.02] text-neutral-300 hover:border-white/35'
                            }`}
                          >
                            <span>Flex container · gap 12px</span>
                            <span className="shrink-0 whitespace-nowrap text-neutral-500">
                              280 × 56
                            </span>
                          </button>
                        </div>

                        <div className="mt-3 flex justify-end">
                          <button
                            type="button"
                            onClick={() => setSelectedId('button')}
                            data-active={selectedId === 'button'}
                            aria-pressed={selectedId === 'button'}
                            className={`hud-target rounded-lg px-5 py-2.5 text-xs font-medium transition-colors ${
                              selectedId === 'button'
                                ? 'bg-white text-neutral-950'
                                : 'bg-neutral-200 text-neutral-950 hover:bg-white'
                            }`}
                          >
                            Export Context
                          </button>
                        </div>
                      </div>

                      <div className="mt-4 flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.2em] text-neutral-600">
                        <span>Select: badge / container / button</span>
                        <span>Alt + I</span>
                      </div>
                    </div>
                  </div>

                  {/* Output panel */}
                  <div className="flex flex-col bg-[#070707] lg:col-span-5">
                    <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-3">
                      <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-neutral-500">
                        Inspector output
                      </span>
                      <div className="flex items-center border border-white/[0.1] p-0.5">
                        <button
                          type="button"
                          onClick={() => setOutputMode('hud')}
                          className={`px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider transition-colors ${
                            outputMode === 'hud'
                              ? 'bg-neutral-100 text-neutral-950'
                              : 'text-neutral-400 hover:text-neutral-100'
                          }`}
                        >
                          HUD
                        </button>
                        <button
                          type="button"
                          onClick={() => setOutputMode('markdown')}
                          className={`px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider transition-colors ${
                            outputMode === 'markdown'
                              ? 'bg-neutral-100 text-neutral-950'
                              : 'text-neutral-400 hover:text-neutral-100'
                          }`}
                        >
                          Markdown
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-1 flex-col p-5 sm:p-6">
                      {outputMode === 'hud' ? (
                        <div className="font-mono text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-neutral-300">{activeEl.selector}</span>
                            <span className="border border-white/15 bg-white/[0.04] px-2 py-0.5 text-[10px] text-neutral-200">
                              {activeEl.component}
                            </span>
                          </div>
                          <div className="mt-2 break-all text-[13px] text-neutral-100">
                            {activeEl.file}
                          </div>

                          <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-4 border-t border-white/[0.08] pt-5 text-[11px]">
                            <div>
                              <dt className="text-[9px] uppercase tracking-[0.2em] text-neutral-500">
                                Box
                              </dt>
                              <dd className="mt-1 text-neutral-200">{activeEl.dimensions}</dd>
                            </div>
                            <div>
                              <dt className="text-[9px] uppercase tracking-[0.2em] text-neutral-500">
                                Padding
                              </dt>
                              <dd className="mt-1 text-neutral-200">{activeEl.padding}</dd>
                            </div>
                            <div>
                              <dt className="text-[9px] uppercase tracking-[0.2em] text-neutral-500">
                                Margin
                              </dt>
                              <dd className="mt-1 text-neutral-200">{activeEl.margin}</dd>
                            </div>
                            <div>
                              <dt className="text-[9px] uppercase tracking-[0.2em] text-neutral-500">
                                Font
                              </dt>
                              <dd className="mt-1 text-neutral-200">{activeEl.font}</dd>
                            </div>
                            <div className="col-span-2">
                              <dt className="text-[9px] uppercase tracking-[0.2em] text-neutral-500">
                                Styles
                              </dt>
                              <dd className="mt-1 leading-relaxed text-neutral-200">
                                {activeEl.styles}
                              </dd>
                            </div>
                            <div className="col-span-2">
                              <dt className="text-[9px] uppercase tracking-[0.2em] text-neutral-500">
                                Accessibility
                              </dt>
                              <dd className="mt-1 leading-relaxed text-neutral-200">
                                {activeEl.a11y}
                              </dd>
                            </div>
                          </dl>
                        </div>
                      ) : (
                        <div className="flex flex-1 flex-col">
                          <div className="mb-3 flex items-center justify-between gap-2">
                            <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-neutral-500">
                              AI-ready clipboard payload
                            </span>
                            <button
                              type="button"
                              onClick={() => copyWithFeedback(markdownSnippet, setCopiedMarkdown)}
                              className="inline-flex items-center gap-1.5 border border-white/15 bg-white/[0.03] px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wider text-neutral-200 transition-colors hover:border-white/35 hover:bg-white/[0.08]"
                            >
                              {copiedMarkdown ? (
                                <>
                                  <Check className="h-3 w-3" />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3 text-neutral-400" />
                                  Copy Markdown
                                </>
                              )}
                            </button>
                          </div>
                          <pre className="flex-1 overflow-x-auto border border-white/[0.08] bg-black/60 p-4 font-mono text-[11px] leading-relaxed text-neutral-300">
                            {markdownSnippet}
                          </pre>
                        </div>
                      )}

                      <div className="mt-6 flex items-center justify-between border-t border-white/[0.08] pt-4 font-mono text-[10px] uppercase tracking-[0.2em] text-neutral-500">
                        <span>{outputMode === 'hud' ? 'HUD view' : 'Markdown export'}</span>
                        <span className="flex items-center gap-1.5">
                          <kbd className="border border-white/15 bg-white/[0.03] px-1.5 py-0.5 text-[10px] tracking-normal text-neutral-300">
                            Alt + I
                          </kbd>
                          toggles anywhere
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ============ MARQUEE ============ */}
        <div className="marquee-wrap overflow-hidden border-b border-white/[0.08] bg-[#080808] py-4">
          <div className="marquee-track items-center">
            {[0, 1].map((pass) => (
              <div
                key={pass}
                className="flex shrink-0 items-center"
                aria-hidden={pass === 1 ? 'true' : undefined}
              >
                {MARQUEE_ITEMS.map((item) => (
                  <span
                    key={`${pass}-${item}`}
                    className="flex items-center gap-8 whitespace-nowrap px-8 font-mono text-[11px] uppercase tracking-[0.26em] text-neutral-500"
                  >
                    {item}
                    <span className="text-neutral-300">✦</span>
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>

        {/* ============ CAPABILITIES ============ */}
        <section id="capabilities" className="scroll-mt-16 border-b border-white/[0.08]">
          <div className="mx-auto max-w-[1400px] px-6 py-24 lg:px-10 lg:py-32">
            <div className="grid gap-8 lg:grid-cols-12">
              <div data-reveal className="lg:col-span-4">
                <div className="font-mono text-[10px] uppercase tracking-[0.26em] text-neutral-500">
                  02 / Capabilities
                </div>
                <h2 className="mt-6 text-balance text-4xl font-semibold leading-[0.98] tracking-[-0.035em] text-neutral-50 sm:text-5xl">
                  Built for{' '}
                  <span className="font-serif text-[1.08em] font-normal italic text-neutral-400">
                    real
                  </span>{' '}
                  frontend debugging.
                </h2>
              </div>
              <div data-reveal className="flex flex-col justify-end lg:col-span-5 lg:col-start-8">
                <p className="max-w-md text-[15px] leading-relaxed text-neutral-400">
                  Every inspector module runs locally in your browser. No accounts, no cloud sync,
                  no external requests — just precise, structured context about the pixel you are
                  pointing at.
                </p>
              </div>
            </div>

            {/* Editorial capability rows */}
            <div className="mt-16 border-t border-white/[0.1]">
              {CAPABILITIES.map((cap, i) => (
                <div
                  key={cap.index}
                  data-reveal
                  style={{ '--reveal-delay': `${i * 60}ms` } as React.CSSProperties}
                  className="cap-row group grid cursor-default grid-cols-12 items-start gap-x-4 gap-y-3 border-b border-white/[0.1] px-4 py-7 sm:items-center sm:px-6 lg:py-8"
                >
                  <div className="cap-index col-span-2 font-mono text-xs tracking-wider text-neutral-500 sm:col-span-1">
                    {cap.index}
                  </div>

                  <div className="col-span-10 sm:col-span-6 lg:col-span-6">
                    <div className="font-mono text-[10px] uppercase tracking-[0.24em] text-neutral-500 cap-muted">
                      {cap.tag}
                    </div>
                    <h3 className="mt-2 text-xl font-medium tracking-tight text-neutral-100 sm:text-2xl">
                      {cap.title}
                    </h3>
                    <p className="cap-muted mt-2 max-w-xl text-sm leading-relaxed text-neutral-400">
                      {cap.description}
                    </p>
                  </div>

                  <div className="col-span-12 flex flex-row flex-wrap items-center gap-2 sm:col-span-5 sm:flex-col sm:items-end sm:gap-1.5">
                    {cap.meta.map((m) => (
                      <span
                        key={m}
                        className="cap-muted border border-white/15 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.16em] text-neutral-300 group-hover:border-black/20"
                      >
                        {m}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ============ INSTALL ============ */}
        <section id="install" className="scroll-mt-16 border-b border-white/[0.08]">
          <div className="mx-auto max-w-[1400px] px-6 py-24 lg:px-10 lg:py-32">
            <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
              <div data-reveal>
                <div className="font-mono text-[10px] uppercase tracking-[0.26em] text-neutral-500">
                  03 / Installation
                </div>
                <h2 className="mt-6 max-w-3xl text-balance text-4xl font-semibold leading-[0.98] tracking-[-0.035em] text-neutral-50 sm:text-5xl">
                  Load in Chrome in{' '}
                  <span className="font-serif text-[1.08em] font-normal italic text-neutral-400">
                    30 seconds.
                  </span>
                </h2>
                <p className="mt-4 max-w-lg text-[15px] text-neutral-400">
                  Works on Chrome, Arc, Brave, and Edge — no Chrome Web Store required.
                </p>
              </div>

              <a
                data-reveal
                href={DOWNLOAD_URL}
                download="ui-context-inspector-v0.1.0.zip"
                className="inline-flex w-fit shrink-0 items-center gap-2.5 border border-white/15 bg-white/[0.03] px-4 py-2.5 font-mono text-xs text-neutral-200 transition-colors hover:border-white/35 hover:bg-white/[0.07]"
              >
                <FolderArchive className="h-3.5 w-3.5 text-neutral-400" />
                ui-context-inspector-v0.1.0.zip
                <span className="text-neutral-500">360 KB</span>
              </a>
            </div>

            <div className="mt-14 grid border border-white/[0.1] md:grid-cols-3">
              {/* Step 01 */}
              <div
                data-reveal
                className="group relative border-b border-white/[0.1] p-8 transition-colors hover:bg-white/[0.025] md:border-b-0 md:border-r lg:p-10"
              >
                <div className="flex items-start justify-between">
                  <span className="font-serif text-6xl italic leading-none text-neutral-600 transition-colors group-hover:text-neutral-300">
                    01
                  </span>
                  <span className="font-mono text-[10px] uppercase tracking-[0.24em] text-neutral-600">
                    Download
                  </span>
                </div>
                <h3 className="mt-10 text-lg font-medium tracking-tight text-neutral-100">
                  Download &amp; unzip
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-neutral-400">
                  Grab the <span className="text-neutral-200">.zip</span> package and extract the
                  folder anywhere on your machine.
                </p>
              </div>

              {/* Step 02 */}
              <div
                data-reveal
                style={{ '--reveal-delay': '100ms' } as React.CSSProperties}
                className="group relative border-b border-white/[0.1] p-8 transition-colors hover:bg-white/[0.025] md:border-b-0 md:border-r lg:p-10"
              >
                <div className="flex items-start justify-between">
                  <span className="font-serif text-6xl italic leading-none text-neutral-600 transition-colors group-hover:text-neutral-300">
                    02
                  </span>
                  <span className="font-mono text-[10px] uppercase tracking-[0.24em] text-neutral-600">
                    Enable
                  </span>
                </div>
                <h3 className="mt-10 text-lg font-medium tracking-tight text-neutral-100">
                  Enable developer mode
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-neutral-400">
                  Open{' '}
                  <button
                    type="button"
                    onClick={() =>
                      copyWithFeedback('chrome://extensions', setCopiedExtUrl)
                    }
                    className="inline-flex items-center gap-1.5 border border-white/15 bg-white/[0.04] px-1.5 py-0.5 font-mono text-xs text-neutral-200 transition-colors hover:border-white/35 hover:bg-white/[0.09]"
                  >
                    chrome://extensions
                    {copiedExtUrl ? (
                      <Check className="h-3 w-3 text-neutral-100" />
                    ) : (
                      <Copy className="h-3 w-3 text-neutral-500" />
                    )}
                  </button>{' '}
                  and switch on <span className="text-neutral-200">Developer mode</span>.
                </p>
              </div>

              {/* Step 03 */}
              <div
                data-reveal
                style={{ '--reveal-delay': '200ms' } as React.CSSProperties}
                className="group relative p-8 transition-colors hover:bg-white/[0.025] lg:p-10"
              >
                <div className="flex items-start justify-between">
                  <span className="font-serif text-6xl italic leading-none text-neutral-600 transition-colors group-hover:text-neutral-300">
                    03
                  </span>
                  <span className="font-mono text-[10px] uppercase tracking-[0.24em] text-neutral-600">
                    Load
                  </span>
                </div>
                <h3 className="mt-10 text-lg font-medium tracking-tight text-neutral-100">
                  Load unpacked
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-neutral-400">
                  Click <span className="text-neutral-200">Load unpacked</span>, pick the extracted
                  folder, then press{' '}
                  <kbd className="border border-white/20 bg-white/[0.04] px-1.5 py-0.5 font-mono text-xs text-neutral-100">
                    Alt+I
                  </kbd>{' '}
                  on any page.
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[10px] uppercase tracking-[0.22em] text-neutral-600">
              <span>Chrome</span>
              <span className="text-neutral-800">/</span>
              <span>Arc</span>
              <span className="text-neutral-800">/</span>
              <span>Brave</span>
              <span className="text-neutral-800">/</span>
              <span>Edge</span>
              <span className="ml-auto hidden sm:inline">No web store — sideload in seconds</span>
            </div>
          </div>
        </section>

        {/* ============ SHORTCUTS + IDE ============ */}
        <section id="shortcuts" className="scroll-mt-16 border-b border-white/[0.08]">
          <div className="mx-auto max-w-[1400px] px-6 py-24 lg:px-10 lg:py-32">
            <div data-reveal className="max-w-3xl">
              <div className="font-mono text-[10px] uppercase tracking-[0.26em] text-neutral-500">
                04 / Controls
              </div>
              <h2 className="mt-6 text-balance text-4xl font-semibold leading-[0.98] tracking-[-0.035em] text-neutral-50 sm:text-5xl">
                Keyboard-first,{' '}
                <span className="font-serif text-[1.08em] font-normal italic text-neutral-400">
                  editor-bound.
                </span>
              </h2>
            </div>

            <div className="mt-14 grid gap-6 lg:grid-cols-12">
              {/* Shortcut table */}
              <div
                data-reveal
                className="border border-white/[0.1] lg:col-span-7"
              >
                <div className="flex items-center justify-between border-b border-white/[0.1] px-6 py-4 font-mono text-[10px] uppercase tracking-[0.24em] text-neutral-500">
                  <span>Shortcut</span>
                  <span>Action</span>
                </div>
                <div className="divide-y divide-white/[0.08]">
                  {SHORTCUTS.map((item, i) => (
                    <div
                      key={item.keys}
                      className="group flex items-center gap-4 px-6 py-5 transition-colors hover:bg-white/[0.03]"
                    >
                      <span className="w-6 shrink-0 font-mono text-[10px] text-neutral-600">
                        {String(i + 1).padStart(2, '0')}
                      </span>
                      <span className="flex-1 text-sm text-neutral-300 transition-colors group-hover:text-neutral-50">
                        {item.action}
                      </span>
                      <kbd className="shrink-0 whitespace-nowrap border border-white/15 bg-white/[0.03] px-2.5 py-1 font-mono text-xs text-neutral-200 transition-colors group-hover:border-white/35 group-hover:bg-white/[0.08]">
                        {item.keys}
                      </kbd>
                    </div>
                  ))}
                </div>
              </div>

              {/* IDE deep-link panel */}
              <div
                data-reveal
                style={{ '--reveal-delay': '120ms' } as React.CSSProperties}
                className="flex flex-col border border-white/[0.1] bg-[#080808] p-7 lg:col-span-5 lg:p-8"
              >
                <div className="font-mono text-[10px] uppercase tracking-[0.24em] text-neutral-500">
                  IDE deep-link protocol
                </div>
                <p className="mt-4 text-sm leading-relaxed text-neutral-400">
                  Choose your editor, then jump from any inspected DOM node straight to its exact
                  source line.
                </p>

                <div className="mt-6 flex flex-wrap gap-2">
                  {IDE_PROTOCOLS.map((ide) => (
                    <button
                      key={ide.id}
                      type="button"
                      onClick={() => setActiveIde(ide.id)}
                      className={`border px-3.5 py-2 font-mono text-xs transition-colors ${
                        activeIde === ide.id
                          ? 'border-neutral-100 bg-neutral-100 text-neutral-950'
                          : 'border-white/15 bg-white/[0.02] text-neutral-400 hover:border-white/35 hover:text-neutral-100'
                      }`}
                    >
                      {ide.label}
                    </button>
                  ))}
                </div>

                <div className="mt-auto pt-10">
                  <div className="mb-2 flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.2em] text-neutral-600">
                    <span>Generated URI</span>
                    <button
                      type="button"
                      onClick={() => copyWithFeedback(activeProtocol.uri, setCopiedUri)}
                      className="inline-flex items-center gap-1.5 text-neutral-400 transition-colors hover:text-neutral-100"
                    >
                      {copiedUri ? (
                        <>
                          <Check className="h-3 w-3" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" /> Copy
                        </>
                      )}
                    </button>
                  </div>
                  <div className="relative border border-white/[0.1] bg-black p-4 pl-5 font-mono text-xs leading-relaxed text-neutral-200">
                    <span
                      className="absolute inset-y-0 left-0 w-px bg-neutral-100"
                      aria-hidden="true"
                    />
                    <span className="break-all">{activeProtocol.uri}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ============ OPEN SOURCE ============ */}
        <section id="open-source" className="scroll-mt-16 border-b border-white/[0.08]">
          <div className="mx-auto max-w-[1400px] px-6 py-24 lg:px-10 lg:py-32">
            <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
              <div data-reveal className="max-w-3xl">
                <div className="font-mono text-[10px] uppercase tracking-[0.26em] text-neutral-500">
                  05 / Open source
                </div>
                <h2 className="mt-6 text-balance text-4xl font-semibold leading-[0.98] tracking-[-0.035em] text-neutral-50 sm:text-5xl">
                  Built in the open.{' '}
                  <span className="font-serif text-[1.08em] font-normal italic text-neutral-400">
                    Made to contribute.
                  </span>
                </h2>
              </div>
              <p data-reveal className="max-w-md text-[15px] leading-relaxed text-neutral-400">
                MIT-licensed, local-first, and fully source-available. Read the code, report bugs,
                suggest features, or open a pull request on GitHub.
              </p>
            </div>

            <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  href: GITHUB_URL,
                  icon: Github,
                  label: 'GitHub repository',
                  title: 'Star & read the source',
                  description: 'Explore the extension, website, docs, and release history.',
                },
                {
                  href: GITHUB_CONTRIBUTING_URL,
                  icon: GitPullRequest,
                  label: 'Contributing',
                  title: 'Open a pull request',
                  description: 'Setup steps, coding conventions, and the PR checklist.',
                },
                {
                  href: GITHUB_ISSUES_URL,
                  icon: Bug,
                  label: 'Issues',
                  title: 'Report a bug or idea',
                  description: 'Use the bug report and feature request templates.',
                },
                {
                  href: GITHUB_SECURITY_URL,
                  icon: ShieldCheck,
                  label: 'Security',
                  title: 'Report privately',
                  description: 'Follow the security policy for vulnerability disclosures.',
                },
              ].map((item, i) => {
                const Icon = item.icon;
                return (
                  <a
                    key={item.title}
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-reveal
                    style={{ '--reveal-delay': `${i * 70}ms` } as React.CSSProperties}
                    className="group flex flex-col border border-white/[0.1] bg-white/[0.02] p-6 transition-colors hover:border-white/30 hover:bg-white/[0.04]"
                  >
                    <div className="flex items-start justify-between">
                      <span className="inline-flex h-9 w-9 items-center justify-center border border-white/15 text-neutral-200 transition-colors group-hover:border-white/35 group-hover:text-white">
                        <Icon className="h-4 w-4" />
                      </span>
                      <ArrowUpRight className="h-4 w-4 text-neutral-600 transition-colors group-hover:text-neutral-200" />
                    </div>
                    <div className="mt-8 font-mono text-[10px] uppercase tracking-[0.22em] text-neutral-500">
                      {item.label}
                    </div>
                    <h3 className="mt-3 text-base font-medium tracking-tight text-neutral-100">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-neutral-400">
                      {item.description}
                    </p>
                  </a>
                );
              })}
            </div>

            <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-2 font-mono text-[10px] uppercase tracking-[0.2em] text-neutral-600">
              <a
                href={`${GITHUB_URL}/blob/main/LICENSE`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 transition-colors hover:text-neutral-300"
              >
                <FileText className="h-3 w-3" />
                MIT License
              </a>
              <a
                href={GITHUB_CONDUCT_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 transition-colors hover:text-neutral-300"
              >
                <Heart className="h-3 w-3" />
                Code of Conduct
              </a>
              <span>Contributors welcome — issues and PRs are reviewed</span>
            </div>
          </div>
        </section>

        {/* ============ CLOSING CTA ============ */}
        <section className="relative overflow-hidden">
          <div className="glow-top pointer-events-none absolute inset-0" aria-hidden="true" />
          <div className="hero-grid pointer-events-none absolute inset-0" aria-hidden="true" />

          <div className="relative mx-auto max-w-[1400px] px-6 py-28 text-center lg:px-10 lg:py-40">
            <div
              data-reveal
              className="inline-flex items-center gap-2.5 font-mono text-[10px] uppercase tracking-[0.26em] text-neutral-500"
            >
              <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-neutral-100" />
              Ready when you are
            </div>

            <h2
              data-reveal
              style={{ '--reveal-delay': '80ms' } as React.CSSProperties}
              className="mx-auto mt-8 max-w-5xl text-balance text-[clamp(2.75rem,7.5vw,6.25rem)] font-semibold leading-[0.94] tracking-[-0.045em] text-neutral-50"
            >
              Stop describing.
              <br />
              <span className="font-serif text-[1.06em] font-normal italic text-neutral-400">
                Start inspecting.
              </span>
            </h2>

            <div
              data-reveal
              style={{ '--reveal-delay': '160ms' } as React.CSSProperties}
              className="mt-10 flex flex-wrap items-center justify-center gap-3"
            >
              <a
                href={DOWNLOAD_URL}
                download="ui-context-inspector-v0.1.0.zip"
                className="group inline-flex items-center gap-2.5 bg-neutral-100 px-6 py-3.5 text-sm font-medium text-neutral-950 transition-colors hover:bg-white"
              >
                <ArrowDownToLine className="h-4 w-4" />
                Download extension
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </a>
              <a
                href="#top"
                className="inline-flex items-center gap-2 border border-white/15 px-6 py-3.5 text-sm font-medium text-neutral-200 transition-colors hover:border-white/35 hover:bg-white/[0.04]"
              >
                Replay inspector
                <ArrowUpRight className="h-4 w-4 text-neutral-400" />
              </a>
            </div>

            <div
              data-reveal
              style={{ '--reveal-delay': '220ms' } as React.CSSProperties}
              className="mt-10 font-mono text-[10px] uppercase tracking-[0.24em] text-neutral-600"
            >
              v0.1.0 · 360 KB · Manifest V3 · Zero telemetry
            </div>
          </div>
        </section>
      </main>

      {/* ============ FOOTER ============ */}
      <footer className="border-t border-white/[0.08] bg-[#070707]">
        <div className="mx-auto max-w-[1400px] px-6 py-12 lg:px-10">
          <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
            <div>
              <div className="flex items-center gap-3">
                <BrandMark className="h-8 w-8" />
                <div className="flex flex-col leading-none">
                  <span className="text-base font-semibold tracking-tight text-neutral-100">
                    UI Context Inspector
                  </span>
                  <span className="mt-1.5 font-mono text-[9px] uppercase tracking-[0.22em] text-neutral-500">
                    Inspect · Export · Ship
                  </span>
                </div>
              </div>
              <p className="mt-2 max-w-sm text-xs leading-relaxed text-neutral-500">
                Local-first DOM &amp; component inspector for AI-assisted frontend development.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <a
                href={GITHUB_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-fit items-center gap-1.5 font-mono text-xs text-neutral-300 transition-colors hover:text-white"
              >
                <Github className="h-3.5 w-3.5" />
                GitHub
              </a>
              <a
                href={GITHUB_CONTRIBUTING_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-fit items-center gap-1.5 font-mono text-xs text-neutral-400 transition-colors hover:text-white"
              >
                Contribute
              </a>
              <a
                href={DOWNLOAD_URL}
                download="ui-context-inspector-v0.1.0.zip"
                className="inline-flex w-fit items-center gap-1.5 font-mono text-xs text-neutral-300 transition-colors hover:text-white"
              >
                Download v0.1.0 (.zip)
                <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-white/[0.08] pt-6 font-mono text-[10px] uppercase tracking-[0.2em] text-neutral-600 sm:flex-row">
            <div>© {new Date().getFullYear()} UI Context Inspector</div>
            <div>Manifest V3 · Zero telemetry</div>
          </div>
        </div>
      </footer>
    </div>
  );
}
