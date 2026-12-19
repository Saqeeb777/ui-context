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
  componentName?: string;
  filePath?: string;
  lineNumber?: number;
  framework?: 'react' | 'vue' | 'dom';
  props?: Record<string, string>;
}

export type IdeProtocol = 'vscode' | 'cursor' | 'windsurf' | 'zed';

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
  reset: () => void;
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
    })),
  setActive: (isActive) =>
    set({
      isActive,
      isLocked: false,
      hoveredRect: null,
      selectedElement: null,
      context: null,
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
  reset: () =>
    set({
      isActive: false,
      isLocked: false,
      hoveredRect: null,
      context: null,
    }),
}));
