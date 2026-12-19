import { create } from 'zustand';
import type { LayoutWarning } from '@/core/analyzers/layout-doctor';
import type { A11yAudit } from '@/core/analyzers/a11y';
import type { LayoutStyles } from '@/core/analyzers/styles-inspector';
import type { AssetInfo } from '@/core/analyzers/asset-inspector';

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
  element: Element;
  rect: AnnotationRect;
  context: ElementContext;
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
  pinnedContexts: ElementContext[];
  showGrid: boolean;
  showRerenders: boolean;
  ideProtocol: IdeProtocol;
  hudPosition: HudPosition;
  mode: InspectorMode;
  annotations: Annotation[];
  activeAnnotationId: string | null;
  pendingAnnotation: PendingAnnotation | null;
  isSnappingMode: boolean;
  pendingSnapDataUrl: string | null;
  toggleActive: () => void;
  toggleGrid: () => void;
  toggleRerenders: () => void;
  setIdeProtocol: (protocol: IdeProtocol) => void;
  setActive: (active: boolean) => void;
  setLocked: (locked: boolean) => void;
  setHovered: (rect: DOMRect | null, context: ElementContext | null, el?: Element | null) => void;
  pinCurrent: () => void;
  clearPinned: () => void;
  mergeComponentMetadata: (meta: {
    framework?: 'react' | 'vue' | 'dom';
    componentName?: string;
    filePath?: string;
    lineNumber?: number;
    props?: Record<string, string>;
  }) => void;
  setHudPosition: (pos: HudPosition) => void;
  setMode: (mode: InspectorMode) => void;
  setActiveAnnotationId: (id: string | null) => void;
  setPendingAnnotation: (pending: PendingAnnotation | null) => void;
  setSnappingMode: (snapping: boolean) => void;
  setPendingSnapDataUrl: (url: string | null) => void;
  addAnnotation: (params: {
    element: Element;
    rect: AnnotationRect;
    context: ElementContext;
    intent: AnnotationIntent;
    comment: string;
    screenshotDataUrl?: string;
  }) => Annotation;
  updateAnnotation: (id: string, updates: Partial<Pick<Annotation, 'comment' | 'intent' | 'rect'>>) => void;
  removeAnnotation: (id: string) => void;
  clearAnnotations: () => void;
  loadAnnotationsForPage: () => Promise<void>;
  reset: () => void;
}

function getStorageKey(): string {
  try {
    return `annotations:${window.location.origin}${window.location.pathname}`;
  } catch {
    return 'annotations:default';
  }
}

function persistAnnotations(annotations: Annotation[]): void {
  try {
    const serializable = annotations.map(({ elementRef: _ref, ...rest }) => rest);
    chrome.storage?.local?.set({ [getStorageKey()]: serializable });
  } catch {
    // Ignore outside extension context
  }
}

function reindexAnnotations(annotations: Annotation[]): Annotation[] {
  return annotations.map((item, idx) => ({ ...item, index: idx + 1 }));
}

export const useInspectorStore = create<InspectorState>((set) => ({
  isActive: false,
  isLocked: false,
  hoveredRect: null,
  selectedElement: null,
  context: null,
  pinnedContexts: [],
  showGrid: false,
  showRerenders: false,
  ideProtocol: 'vscode',
  hudPosition: { x: 20, y: 20 },
  mode: 'inspect',
  annotations: [],
  activeAnnotationId: null,
  pendingAnnotation: null,
  isSnappingMode: false,
  pendingSnapDataUrl: null,
  toggleGrid: () => set((state) => ({ showGrid: !state.showGrid })),
  toggleRerenders: () => set((state) => ({ showRerenders: !state.showRerenders })),
  setIdeProtocol: (ideProtocol) => {
    set({ ideProtocol });
    try {
      chrome.storage?.local?.set({ ideProtocol });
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
      mode: 'inspect',
    }),
  setLocked: (isLocked) => set({ isLocked }),
  setHovered: (hoveredRect, context, el = null) =>
    set({ hoveredRect, context, selectedElement: el }),
  pinCurrent: () =>
    set((state) => {
      if (!state.context) return state;
      const next = [...state.pinnedContexts.slice(-1), state.context];
      return { pinnedContexts: next };
    }),
  clearPinned: () => set({ pinnedContexts: [] }),
  mergeComponentMetadata: (meta) =>
    set((state) => (state.context ? { context: { ...state.context, ...meta } } : state)),
  setHudPosition: (hudPosition) => set({ hudPosition }),
  setMode: (mode) => set({ mode, pendingAnnotation: null }),
  setActiveAnnotationId: (activeAnnotationId) => set({ activeAnnotationId }),
  setPendingAnnotation: (pendingAnnotation) => set({ pendingAnnotation }),
  setSnappingMode: (isSnappingMode) => set({ isSnappingMode }),
  setPendingSnapDataUrl: (pendingSnapDataUrl) => set({ pendingSnapDataUrl }),
  addAnnotation: ({ element, rect, context, intent, comment, screenshotDataUrl }) => {
    const newAnnotation: Annotation = {
      id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      index: 0,
      intent,
      comment: comment.trim(),
      elementRef: typeof WeakRef !== 'undefined' ? new WeakRef(element) : null,
      fallbackSelector: context.selector,
      rect,
      context,
      screenshotDataUrl,
      createdAt: Date.now(),
    };
    set((state) => {
      const next = reindexAnnotations([...state.annotations, newAnnotation]);
      persistAnnotations(next);
      return {
        annotations: next,
        activeAnnotationId: newAnnotation.id,
        pendingAnnotation: null,
      };
    });
    return newAnnotation;
  },
  updateAnnotation: (id, updates) =>
    set((state) => {
      const next = state.annotations.map((ann) =>
        ann.id === id ? { ...ann, ...updates } : ann
      );
      persistAnnotations(next);
      return { annotations: next };
    }),
  removeAnnotation: (id) =>
    set((state) => {
      const next = reindexAnnotations(state.annotations.filter((ann) => ann.id !== id));
      persistAnnotations(next);
      return {
        annotations: next,
        activeAnnotationId: state.activeAnnotationId === id ? null : state.activeAnnotationId,
      };
    }),
  clearAnnotations: () => {
    persistAnnotations([]);
    set({ annotations: [], activeAnnotationId: null, pendingAnnotation: null });
  },
  loadAnnotationsForPage: async () => {
    try {
      const key = getStorageKey();
      const result = await chrome.storage?.local?.get(key);
      const saved = result?.[key];
      if (Array.isArray(saved)) {
        const hydrated: Annotation[] = saved.map((item, idx) => {
          const el = item.fallbackSelector ? document.querySelector(item.fallbackSelector) : null;
          return {
            ...item,
            index: idx + 1,
            elementRef: el && typeof WeakRef !== 'undefined' ? new WeakRef(el) : null,
          };
        });
        set({ annotations: hydrated });
      }
    } catch {
      // Ignore outside extension context
    }
  },
  reset: () =>
    set({
      isActive: false,
      isLocked: false,
      hoveredRect: null,
      context: null,
      pendingAnnotation: null,
    }),
}));
