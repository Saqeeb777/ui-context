import { create } from 'zustand';
import type { LayoutWarning } from '@/core/analyzers/layout-doctor';
import type { A11yAudit } from '@/core/analyzers/a11y';
import type { LayoutStyles } from '@/core/analyzers/styles-inspector';
import type { AssetInfo } from '@/core/analyzers/asset-inspector';
import { safeQuerySelector } from '@/utils/dom';
import { sanitizeFilePath, sanitizeLineNumber } from '@/utils/metadata';

export interface BoxSpacing {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface ElementContext {
  tag: string;
  id: string | null;
  classes: string[];
  width: number;
  height: number;
  fontFamily: string;
  fontSize: string;
  fontWeight: string;
  lineHeight: string;
  color: string;
  backgroundColor: string;
  margin: BoxSpacing;
  padding: BoxSpacing;
  selector: string;
  breadcrumb: string[];
  layoutWarnings: LayoutWarning[];
  a11y: A11yAudit;
  layoutStyles: LayoutStyles;
  assetInfo?: AssetInfo;
  cssTokens?: string[];
  textSnippet?: string;
  section?: string;
  nearbyText?: string;
  componentName?: string;
  filePath?: string;
  lineNumber?: number;
  framework?: 'react' | 'vue' | 'dom';
  props?: Record<string, string>;
}

export type IdeProtocol = 'vscode' | 'cursor' | 'windsurf' | 'zed';
export type InspectorMode = 'inspect' | 'annotate';
export type AnnotationIntent = 'fix' | 'style' | 'layout' | 'a11y' | 'copy' | 'remove';
export type AnnotationPriority = 'blocking' | 'major' | 'minor';

export interface AnnotationRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface Annotation {
  id: string;
  index: number;
  intent: AnnotationIntent;
  priority?: AnnotationPriority;
  comment: string;
  elementRef?: WeakRef<Element> | null;
  fallbackSelector: string;
  rect: AnnotationRect;
  context: ElementContext;
  screenshotDataUrl?: string;
  createdAt: number;
}

export interface PendingAnnotation {
  draftId?: string;
  element: Element;
  rect: AnnotationRect;
  context: ElementContext;
  cursor?: { x: number; y: number };
}

export interface HudPosition {
  x: number;
  y: number;
}

interface InspectorState {
  isActive: boolean;
  isLocked: boolean;
  hoveredRect: DOMRect | null;
  selectedElement: Element | null;
  context: ElementContext | null;
  showGrid: boolean;
  gridColor: string | null;
  ideProtocol: IdeProtocol;
  hudPosition: HudPosition;
  mode: InspectorMode;
  annotations: Annotation[];
  activeAnnotationId: string | null;
  pendingAnnotation: PendingAnnotation | null;
  isSnappingMode: boolean;
  isColorPickerActive: boolean;
  isSelectPaused: boolean;
  toast: { text: string; color?: string } | null;
  pendingSnapDataUrl: string | null;
  reselectAnnotationId: string | null;
  pageRevision: number;
  toggleActive: () => void;
  toggleGrid: () => void;
  setGridColor: (color: string | null) => void;
  setIdeProtocol: (protocol: IdeProtocol) => void;
  setActive: (active: boolean) => void;
  setLocked: (locked: boolean) => void;
  setHovered: (rect: DOMRect | null, context: ElementContext | null, el?: Element | null) => void;
  mergeComponentMetadata: (
    meta: {
      framework?: 'react' | 'vue' | 'dom';
      componentName?: string;
      filePath?: string;
      lineNumber?: number;
      props?: Record<string, string>;
    },
    target?: Element
  ) => void;
  setHudPosition: (pos: HudPosition) => void;
  setMode: (mode: InspectorMode) => void;
  setActiveAnnotationId: (id: string | null) => void;
  setPendingAnnotation: (pending: PendingAnnotation | null) => void;
  setSnappingMode: (snapping: boolean) => void;
  setColorPickerActive: (active: boolean) => void;
  setSelectPaused: (paused: boolean) => void;
  showToast: (text: string, color?: string) => void;
  setPendingSnapDataUrl: (url: string | null) => void;
  setReselectAnnotationId: (id: string | null) => void;
  addAnnotation: (params: {
    element: Element;
    rect: AnnotationRect;
    context: ElementContext;
    intent: AnnotationIntent;
    priority?: AnnotationPriority;
    comment: string;
    screenshotDataUrl?: string;
  }) => Annotation;
  rebindAnnotation: (
    id: string,
    element: Element,
    rect: AnnotationRect,
    context: ElementContext
  ) => void;
  updateAnnotation: (id: string, updates: Partial<Pick<Annotation, 'comment' | 'intent' | 'rect'>>) => void;
  removeAnnotation: (id: string) => void;
  clearAnnotations: () => void;
  flushPendingWrites: () => void;
  loadAnnotationsForPage: () => Promise<void>;
  syncAnnotationsFromStorage: () => Promise<void>;
  switchPage: () => Promise<void>;
  reset: () => void;
}

let toastTimer: ReturnType<typeof setTimeout> | null = null;
let persistTimer: ReturnType<typeof setTimeout> | null = null;
let pendingWrite: (() => void) | null = null;
let persistFailed = false;
let mutationSeq = 0;
let clearedAtSeq = -1;
const deletedAtSeq = new Map<string, number>();
let loadGeneration = 0;
let activeLoads = 0;
// Latest local snapshot per page key for mutations made while a load is in
// flight. Keeping the key captured at mutation time prevents SPA navigation
// from redirecting or losing the write.
const deferredWrites = new Map<string, Annotation[]>();

function getStorageKey(): string {
  try {
    const { origin, pathname, search, hash } = window.location;
    return `annotations:${origin}${pathname}${search}${hash}`;
  } catch {
    return 'annotations:default';
  }
}

function flushPendingWrite(): void {
  if (persistTimer !== null) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  if (pendingWrite) {
    const write = pendingWrite;
    pendingWrite = null;
    write();
  }
}

function stripTransient(annotations: Annotation[]): Omit<Annotation, 'elementRef'>[] {
  return annotations.map(({ elementRef: _ref, ...rest }) => rest);
}

function notifyPersistError(): void {
  if (persistFailed) return;
  persistFailed = true;
  try {
    useInspectorStore.getState().showToast('Could not save notes', '#fb7185');
  } catch {
    // Store not ready yet.
  }
}

function writeSnapshot(snapshot: Omit<Annotation, 'elementRef'>[], key: string): void {
  try {
    if (!chrome?.storage?.local?.set) return;
    const result = chrome.storage.local.set({ [key]: snapshot }) as unknown as
      | Promise<void>
      | undefined;
    if (result && typeof result.catch === 'function') {
      result
        .then(() => {
          persistFailed = false;
        })
        .catch(() => notifyPersistError());
    }
  } catch {
    notifyPersistError();
  }
}

function persistAnnotations(annotations: Annotation[], immediate = true): void {
  // Capture the page key now so a deferred write always lands on the page
  // the edit was made on, even if the URL changes before it is flushed.
  const key = getStorageKey();
  // While a load is in flight, defer writes until it finishes so we never
  // overwrite stored notes with a partial in-memory snapshot. The load's
  // finally block persists every deferred page snapshot.
  if (activeLoads > 0) {
    if (persistTimer !== null) {
      clearTimeout(persistTimer);
      persistTimer = null;
    }
    pendingWrite = null;
    deferredWrites.set(key, annotations);
    return;
  }
  const snapshot = stripTransient(annotations);
  const write = () => writeSnapshot(snapshot, key);

  if (immediate) {
    flushPendingWrite();
    write();
  } else {
    if (persistTimer !== null) {
      clearTimeout(persistTimer);
      persistTimer = null;
    }
    pendingWrite = write;
    persistTimer = setTimeout(() => {
      persistTimer = null;
      pendingWrite = null;
      write();
    }, 220);
  }
}

function reindexAnnotations(annotations: Annotation[]): Annotation[] {
  return annotations.map((item, idx) => ({ ...item, index: idx + 1 }));
}

const VALID_INTENTS: AnnotationIntent[] = ['fix', 'style', 'layout', 'a11y', 'copy', 'remove'];
const VALID_PRIORITIES: AnnotationPriority[] = ['blocking', 'major', 'minor'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function num(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function spacing(value: unknown): BoxSpacing {
  if (!isRecord(value)) return { top: 0, left: 0, right: 0, bottom: 0 };
  return {
    top: num(value.top),
    right: num(value.right),
    bottom: num(value.bottom),
    left: num(value.left),
  };
}

function normalizeContext(raw: unknown): ElementContext | null {
  if (!isRecord(raw)) return null;
  const tag = cleanStoredString(raw.tag, 40) ?? 'div';
  const layoutRaw = isRecord(raw.layoutStyles) ? raw.layoutStyles : {};
  const a11yRaw = isRecord(raw.a11y) ? raw.a11y : {};
  const borderRaw = isRecord(layoutRaw.border) ? layoutRaw.border : {};
  const layoutStyles: LayoutStyles = {
    display: typeof layoutRaw.display === 'string' ? layoutRaw.display : 'block',
    position: typeof layoutRaw.position === 'string' ? layoutRaw.position : 'static',
    zIndex: typeof layoutRaw.zIndex === 'string' ? layoutRaw.zIndex : 'auto',
    overflow: typeof layoutRaw.overflow === 'string' ? layoutRaw.overflow : 'visible',
    borderRadius: typeof layoutRaw.borderRadius === 'string' ? layoutRaw.borderRadius : '0px',
    boxShadow: typeof layoutRaw.boxShadow === 'string' ? layoutRaw.boxShadow : 'none',
    opacity: typeof layoutRaw.opacity === 'string' ? layoutRaw.opacity : '1',
    border: {
      top: num(borderRaw.top),
      right: num(borderRaw.right),
      bottom: num(borderRaw.bottom),
      left: num(borderRaw.left),
    },
  };
  if (typeof layoutRaw.flexDirection === 'string') layoutStyles.flexDirection = layoutRaw.flexDirection;
  if (typeof layoutRaw.flexWrap === 'string') layoutStyles.flexWrap = layoutRaw.flexWrap;
  if (typeof layoutRaw.justifyContent === 'string') layoutStyles.justifyContent = layoutRaw.justifyContent;
  if (typeof layoutRaw.alignItems === 'string') layoutStyles.alignItems = layoutRaw.alignItems;
  if (typeof layoutRaw.gap === 'string') layoutStyles.gap = layoutRaw.gap;
  if (typeof layoutRaw.gridTemplateColumns === 'string') layoutStyles.gridTemplateColumns = layoutRaw.gridTemplateColumns;
  if (typeof layoutRaw.transition === 'string') layoutStyles.transition = layoutRaw.transition;
  if (typeof layoutRaw.animation === 'string') layoutStyles.animation = layoutRaw.animation;

  const a11y: A11yAudit = {
    contrastRatio:
      typeof a11yRaw.contrastRatio === 'number' && Number.isFinite(a11yRaw.contrastRatio)
        ? a11yRaw.contrastRatio
        : null,
    wcagAA: typeof a11yRaw.wcagAA === 'boolean' ? a11yRaw.wcagAA : null,
    wcagAAA: typeof a11yRaw.wcagAAA === 'boolean' ? a11yRaw.wcagAAA : null,
    role: cleanStoredString(a11yRaw.role, 64) ?? null,
    issues: Array.isArray(a11yRaw.issues)
      ? a11yRaw.issues
          .filter((x): x is string => typeof x === 'string')
          .slice(0, 20)
          .map((x) => x.slice(0, 240))
      : [],
  };

  const classes = Array.isArray(raw.classes)
    ? raw.classes.filter((c): c is string => typeof c === 'string').slice(0, 128)
    : [];
  const breadcrumb = Array.isArray(raw.breadcrumb)
    ? raw.breadcrumb.filter((c): c is string => typeof c === 'string').slice(0, 64)
    : [];
  const warnings: LayoutWarning[] = Array.isArray(raw.layoutWarnings)
    ? raw.layoutWarnings
        .filter(isRecord)
        .slice(0, 20)
        .map((w) => ({
          id: cleanStoredString(w.id, 64) ?? 'warning',
          title: cleanStoredString(w.title, 160) ?? 'Warning',
          detail: cleanStoredString(w.detail, 500) ?? '',
        }))
    : [];

  const normalizedProps = normalizeProps(raw.props);
  const normalizedAsset = normalizeAssetInfo(raw.assetInfo);
  const componentName = cleanStoredString(raw.componentName, 120);
  const filePath = sanitizeFilePath(raw.filePath);
  const lineNumber = filePath ? sanitizeLineNumber(raw.lineNumber) : undefined;

  return {
    tag,
    id: cleanStoredString(raw.id, 160) ?? null,
    classes,
    width: num(raw.width),
    height: num(raw.height),
    fontFamily: cleanStoredString(raw.fontFamily, 160) ?? 'system-ui',
    fontSize: cleanStoredString(raw.fontSize, 40) ?? '16px',
    fontWeight: cleanStoredString(raw.fontWeight, 40) ?? '400',
    lineHeight: cleanStoredString(raw.lineHeight, 40) ?? 'normal',
    color: cleanStoredString(raw.color, 80) ?? '#000000',
    backgroundColor: cleanStoredString(raw.backgroundColor, 80) ?? 'transparent',
    margin: spacing(raw.margin),
    padding: spacing(raw.padding),
    selector: cleanSelectorString(raw.selector) ?? tag,
    breadcrumb,
    layoutWarnings: warnings,
    a11y,
    layoutStyles,
    ...(normalizedAsset ? { assetInfo: normalizedAsset } : {}),
    ...(normalizedProps ? { props: normalizedProps } : {}),
    ...(typeof raw.textSnippet === 'string' ? { textSnippet: raw.textSnippet.slice(0, 500) } : {}),
    ...(typeof raw.section === 'string' ? { section: raw.section.slice(0, 500) } : {}),
    ...(typeof raw.nearbyText === 'string' ? { nearbyText: raw.nearbyText.slice(0, 500) } : {}),
    ...(componentName ? { componentName } : {}),
    ...(filePath ? { filePath } : {}),
    ...(lineNumber !== undefined ? { lineNumber } : {}),
    ...(raw.framework === 'react' || raw.framework === 'vue' || raw.framework === 'dom'
      ? { framework: raw.framework }
      : {}),
    ...(Array.isArray(raw.cssTokens)
      ? { cssTokens: raw.cssTokens.filter((x): x is string => typeof x === 'string').slice(0, 32) }
      : {}),
  };
}

function cleanStoredString(value: unknown, maxLength = 160): string | undefined {
  if (typeof value !== 'string') return undefined;
  const cleaned = value
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return undefined;
  return cleaned.slice(0, maxLength);
}

function cleanSelectorString(value: unknown, maxLength = 2000): string | undefined {
  if (typeof value !== 'string') return undefined;
  // Preserve internal whitespace: selectors like [aria-label="Hello  World"]
  // are sensitive to consecutive spaces.
  const cleaned = value
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .trim()
    .slice(0, maxLength);
  return cleaned || undefined;
}

function normalizeProps(raw: unknown): Record<string, string> | undefined {
  if (!isRecord(raw)) return undefined;
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (Object.keys(out).length >= 100) break;
    if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') {
      continue;
    }
    const safeKey = cleanStoredString(key, 64);
    const safeValue = cleanStoredString(String(value), 160);
    if (safeKey && safeValue) out[safeKey] = safeValue;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function normalizeAssetInfo(raw: unknown): AssetInfo | undefined {
  if (!isRecord(raw)) return undefined;
  if (raw.kind === 'img') {
    return {
      kind: 'img',
      naturalWidth: num(raw.naturalWidth),
      naturalHeight: num(raw.naturalHeight),
    };
  }
  if (raw.kind === 'svg') {
    return {
      kind: 'svg',
      viewBox: typeof raw.viewBox === 'string' ? raw.viewBox.slice(0, 240) : null,
      ...(typeof raw.svgCode === 'string' ? { svgCode: raw.svgCode.slice(0, 200_000) } : {}),
    };
  }
  return undefined;
}

function hydrateAnnotation(raw: unknown, idx: number): Annotation | null {
  if (!isRecord(raw)) return null;
  const id = typeof raw.id === 'string' ? raw.id : null;
  const context = normalizeContext(raw.context);
  if (!id || !context) return null;
  const fallbackSelector = cleanSelectorString(raw.fallbackSelector) ?? '';
  const rectRaw = isRecord(raw.rect) ? raw.rect : {};
  const rect: AnnotationRect = {
    top: num(rectRaw.top),
    left: num(rectRaw.left),
    width: num(rectRaw.width),
    height: num(rectRaw.height),
  };
  const el = safeQuerySelector(fallbackSelector);
  const intent = VALID_INTENTS.includes(raw.intent as AnnotationIntent)
    ? (raw.intent as AnnotationIntent)
    : 'fix';
  const priority = VALID_PRIORITIES.includes(raw.priority as AnnotationPriority)
    ? (raw.priority as AnnotationPriority)
    : undefined;
  return {
    id,
    index: idx + 1,
    intent,
    ...(priority ? { priority } : {}),
    comment: typeof raw.comment === 'string' ? raw.comment.slice(0, 10_000) : '',
    elementRef: el && typeof WeakRef !== 'undefined' ? new WeakRef(el) : null,
    fallbackSelector,
    rect,
    context,
    ...(typeof raw.screenshotDataUrl === 'string' &&
    /^data:image\/(png|jpeg|webp);base64,/.test(raw.screenshotDataUrl) &&
    raw.screenshotDataUrl.length <= 20_000_000
      ? { screenshotDataUrl: raw.screenshotDataUrl }
      : {}),
    createdAt: num(raw.createdAt, Date.now()),
  };
}

export const useInspectorStore = create<InspectorState>((set, get) => ({
  isActive: false,
  isLocked: false,
  hoveredRect: null,
  selectedElement: null,
  context: null,
  showGrid: false,
  gridColor: null,
  ideProtocol: 'vscode',
  hudPosition: { x: 20, y: 20 },
  mode: 'inspect',
  annotations: [],
  activeAnnotationId: null,
  pendingAnnotation: null,
  isSnappingMode: false,
  isColorPickerActive: false,
  isSelectPaused: false,
  toast: null,
  pendingSnapDataUrl: null,
  reselectAnnotationId: null,
  pageRevision: 0,
  toggleGrid: () => set((state) => ({ showGrid: !state.showGrid })),
  setGridColor: (gridColor) => {
    if (get().gridColor === gridColor) return;
    set({ gridColor });
    try {
      const result = chrome.storage?.local?.set({ gridColor }) as unknown as
        | Promise<void>
        | undefined;
      if (result && typeof result.catch === 'function') result.catch(() => {});
    } catch {
      // Ignore outside extension context
    }
  },
  setColorPickerActive: (isColorPickerActive) => set({ isColorPickerActive }),
  setSelectPaused: (isSelectPaused) => set({ isSelectPaused }),
  showToast: (text, color) => {
    if (toastTimer !== null) {
      clearTimeout(toastTimer);
    }
    set({ toast: { text, color } });
    toastTimer = setTimeout(() => {
      toastTimer = null;
      set({ toast: null });
    }, 1800);
  },
  setIdeProtocol: (ideProtocol) => {
    if (get().ideProtocol === ideProtocol) return;
    set({ ideProtocol });
    try {
      const result = chrome.storage?.local?.set({ ideProtocol }) as unknown as
        | Promise<void>
        | undefined;
      if (result && typeof result.catch === 'function') result.catch(() => {});
    } catch {
      // Ignore outside extension context
    }
  },
  toggleActive: () =>
    set((state) => ({
      isActive: !state.isActive,
      isLocked: false,
      hoveredRect: null,
      selectedElement: null,
      context: null,
      pendingAnnotation: null,
      activeAnnotationId: null,
      reselectAnnotationId: null,
      isSnappingMode: false,
      isColorPickerActive: false,
      isSelectPaused: false,
      pendingSnapDataUrl: null,
      mode: 'inspect',
    })),
  setActive: (isActive) =>
    set({
      isActive,
      isLocked: false,
      hoveredRect: null,
      selectedElement: null,
      context: null,
      pendingAnnotation: null,
      activeAnnotationId: null,
      reselectAnnotationId: null,
      isSnappingMode: false,
      isColorPickerActive: false,
      isSelectPaused: false,
      pendingSnapDataUrl: null,
      mode: 'inspect',
    }),
  setLocked: (isLocked) => set({ isLocked }),
  setHovered: (hoveredRect, context, el = null) =>
    set({ hoveredRect, context, selectedElement: el }),
  mergeComponentMetadata: (meta, target) =>
    set((state) => {
      const pendingMatches = target
        ? state.pendingAnnotation?.element === target
        : state.pendingAnnotation?.element === state.selectedElement;
      const pendingAnnotation = state.pendingAnnotation && pendingMatches
        ? {
            ...state.pendingAnnotation,
            context: { ...state.pendingAnnotation.context, ...meta },
          }
        : state.pendingAnnotation;
      const contextMatches = !target || state.selectedElement === target;
      const context =
        state.context && contextMatches ? { ...state.context, ...meta } : state.context;
      let annotations = state.annotations;
      const annotationTarget = target ?? state.selectedElement;
      if (state.activeAnnotationId && annotationTarget) {
        let changed = false;
        const next = annotations.map((ann) => {
          if (ann.id !== state.activeAnnotationId) return ann;
          if (ann.elementRef?.deref() !== annotationTarget) return ann;
          changed = true;
          return { ...ann, context: { ...ann.context, ...meta } };
        });
        if (changed) {
          annotations = next;
          persistAnnotations(next, false);
        }
      }
      return {
        context,
        pendingAnnotation,
        ...(annotations !== state.annotations ? { annotations } : {}),
      };
    }),
  setHudPosition: (hudPosition) => set({ hudPosition }),
  setMode: (mode) => set({ mode, pendingAnnotation: null }),
  setActiveAnnotationId: (activeAnnotationId) => set({ activeAnnotationId }),
  setPendingAnnotation: (pendingAnnotation) => set({ pendingAnnotation }),
  setSnappingMode: (isSnappingMode) => set({ isSnappingMode }),
  setPendingSnapDataUrl: (pendingSnapDataUrl) => set({ pendingSnapDataUrl }),
  setReselectAnnotationId: (reselectAnnotationId) => set({ reselectAnnotationId }),
  addAnnotation: ({ element, rect, context, intent, priority, comment, screenshotDataUrl }) => {
    const newAnnotation: Annotation = {
      id:
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      index: 0,
      intent,
      priority,
      comment: comment.trim(),
      elementRef: typeof WeakRef !== 'undefined' ? new WeakRef(element) : null,
      fallbackSelector: context.selector,
      rect,
      context,
      screenshotDataUrl,
      createdAt: Date.now(),
    };
    set((state) => {
      mutationSeq++;
      const next = reindexAnnotations([...state.annotations, newAnnotation]);
      persistAnnotations(next, true);
      return {
        annotations: next,
        activeAnnotationId: newAnnotation.id,
        pendingAnnotation: null,
      };
    });
    return newAnnotation;
  },
  rebindAnnotation: (id, element, rect, context) =>
    set((state) => {
      mutationSeq++;
      const next = state.annotations.map((ann) =>
        ann.id === id
          ? {
              ...ann,
              elementRef: typeof WeakRef !== 'undefined' ? new WeakRef(element) : null,
              fallbackSelector: context.selector,
              rect,
              context,
              screenshotDataUrl: undefined,
            }
          : ann
      );
      persistAnnotations(next, true);
      return { annotations: next, reselectAnnotationId: null, activeAnnotationId: id };
    }),
  updateAnnotation: (id, updates) =>
    set((state) => {
      const next = state.annotations.map((ann) =>
        ann.id === id ? { ...ann, ...updates } : ann
      );
      // Typing in a comment textarea updates frequently; debounce storage writes.
      persistAnnotations(next, false);
      return { annotations: next };
    }),
  removeAnnotation: (id) =>
    set((state) => {
      mutationSeq++;
      if (activeLoads > 0) deletedAtSeq.set(id, mutationSeq);
      const next = reindexAnnotations(state.annotations.filter((ann) => ann.id !== id));
      persistAnnotations(next, true);
      return {
        annotations: next,
        activeAnnotationId: state.activeAnnotationId === id ? null : state.activeAnnotationId,
        reselectAnnotationId: state.reselectAnnotationId === id ? null : state.reselectAnnotationId,
      };
    }),
  clearAnnotations: () => {
    mutationSeq++;
    clearedAtSeq = mutationSeq;
    deletedAtSeq.clear();
    persistAnnotations([], true);
    set({
      annotations: [],
      activeAnnotationId: null,
      pendingAnnotation: null,
      reselectAnnotationId: null,
    });
  },
  flushPendingWrites: () => {
    flushPendingWrite();
  },
  loadAnnotationsForPage: async () => {
    const generation = ++loadGeneration;
    const startSeq = mutationSeq;
    activeLoads++;
    try {
      const key = getStorageKey();
      const result = await chrome.storage?.local?.get(key);
      if (generation !== loadGeneration) return;

      const existing = get().annotations;
      // User cleared everything while loading: keep local state (including any
      // notes added after the clear) and let the finally block persist it.
      if (clearedAtSeq > startSeq) return;

      const saved = result?.[key];
      if (!Array.isArray(saved)) return;
      const deletedDuringLoad = new Set<string>();
      for (const [id, seq] of deletedAtSeq) {
        if (seq > startSeq) deletedDuringLoad.add(id);
      }
      const hydrated = saved
        .map((item, idx) => hydrateAnnotation(item, idx))
        .filter((a): a is Annotation => a !== null && !deletedDuringLoad.has(a.id));

      // Include any local edits for this page made while the load was in
      // flight (e.g. after navigating away and back before a deferred write).
      const localById = new Map<string, Annotation>();
      for (const ann of deferredWrites.get(key) ?? []) {
        if (!deletedDuringLoad.has(ann.id)) localById.set(ann.id, ann);
      }
      for (const ann of existing) localById.set(ann.id, ann);
      const local = Array.from(localById.values());

      if (hydrated.length === 0 && local.length === 0) return;
      const localIds = new Set(local.map((a) => a.id));
      const merged = reindexAnnotations([
        ...hydrated.filter((a) => !localIds.has(a.id)),
        ...local,
      ]);
      set({ annotations: merged });
    } catch {
      // Ignore outside extension context / corrupt storage
    } finally {
      activeLoads = Math.max(0, activeLoads - 1);
      if (activeLoads === 0) {
        deletedAtSeq.clear();
        clearedAtSeq = -1;
        if (deferredWrites.size > 0) {
          const currentKey = getStorageKey();
          const currentAnnotations = get().annotations;
          for (const [key, snapshot] of deferredWrites) {
            // The current page's state already contains the merged result of
            // this load; other pages keep the snapshot captured at mutation time.
            writeSnapshot(
              stripTransient(key === currentKey ? currentAnnotations : snapshot),
              key
            );
          }
          deferredWrites.clear();
        }
      }
    }
  },
  syncAnnotationsFromStorage: async () => {
    try {
      const key = getStorageKey();
      const result = await chrome.storage?.local?.get(key);
      const saved = result?.[key];
      const hydrated = Array.isArray(saved)
        ? saved
            .map((item, idx) => hydrateAnnotation(item, idx))
            .filter((a): a is Annotation => a !== null)
        : [];
      const current = get().annotations;
      if (JSON.stringify(stripTransient(current)) === JSON.stringify(stripTransient(hydrated))) {
        return;
      }
      const activeId = get().activeAnnotationId;
      set({
        annotations: hydrated,
        activeAnnotationId: hydrated.some((a) => a.id === activeId) ? activeId : null,
      });
    } catch {
      // Ignore outside extension context / corrupt storage
    }
  },
  switchPage: async () => {
    // Persist any debounced edit to the page being left, then swap annotation state.
    flushPendingWrite();
    set((state) => ({
      annotations: [],
      activeAnnotationId: null,
      pendingAnnotation: null,
      reselectAnnotationId: null,
      isLocked: false,
      hoveredRect: null,
      selectedElement: null,
      context: null,
      isSnappingMode: false,
      isColorPickerActive: false,
      isSelectPaused: false,
      pendingSnapDataUrl: null,
      mode: 'inspect',
      pageRevision: state.pageRevision + 1,
    }));
    await get().loadAnnotationsForPage();
  },
  reset: () =>
    set({
      isActive: false,
      isLocked: false,
      hoveredRect: null,
      selectedElement: null,
      context: null,
      pendingAnnotation: null,
      activeAnnotationId: null,
      reselectAnnotationId: null,
      isSnappingMode: false,
      isColorPickerActive: false,
      isSelectPaused: false,
      pendingSnapDataUrl: null,
      mode: 'inspect',
    }),
}));
