import { useEffect, useRef } from 'react';
import { useInspectorStore } from '@/store/inspector-store';
import { analyzeElement } from '@/core/analyzers/typography';
import {
  getDeepActiveElement,
  getPostMessageTargetOrigin,
  isEditableElement,
  isExtensionElement,
} from '@/utils/dom';
import { sanitizeComponentMetadata } from '@/utils/metadata';

const TARGET_ATTR = 'data-ui-context-target';

function makeToken(): string {
  return `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Tracks hovered elements with rAF throttling and supports click-to-lock + Esc to exit.
 */
export function useElementPicker(): void {
  const isActive = useInspectorStore((s) => s.isActive);
  const isLocked = useInspectorStore((s) => s.isLocked);
  const setHovered = useInspectorStore((s) => s.setHovered);
  const mergeComponentMetadata = useInspectorStore((s) => s.mergeComponentMetadata);
  const setLocked = useInspectorStore((s) => s.setLocked);
  const setActive = useInspectorStore((s) => s.setActive);

  const rafId = useRef<number | null>(null);
  const lastTarget = useRef<Element | null>(null);
  const latestRequestId = useRef<string | null>(null);
  const markedElement = useRef<Element | null>(null);
  const markerCleanupTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!isActive) return;

    const clearMarker = () => {
      if (markerCleanupTimer.current !== null) {
        clearTimeout(markerCleanupTimer.current);
        markerCleanupTimer.current = null;
      }
      if (markedElement.current) {
        try {
          markedElement.current.removeAttribute(TARGET_ATTR);
        } catch {
          // Ignore disconnected elements.
        }
        markedElement.current = null;
      }
    };

    const requestMetadata = (target: Element, x: number, y: number) => {
      clearMarker();
      const token = makeToken();
      latestRequestId.current = token;
      try {
        target.setAttribute(TARGET_ATTR, token);
        markedElement.current = target;
      } catch {
        // Ignore elements that reject attributes.
      }
      markerCleanupTimer.current = setTimeout(() => {
        if (latestRequestId.current === token) clearMarker();
      }, 1200);
      try {
        window.postMessage(
          { type: 'UI_CTX_INSPECT_REQUEST', requestId: token, token, x, y },
          getPostMessageTargetOrigin()
        );
      } catch {
        // Ignore postMessage failures on exotic documents.
      }
    };

    const handleBridgeMessage = (event: MessageEvent) => {
      if (event.source !== window) return;
      const data = event.data as {
        type?: string;
        requestId?: string;
        metadata?: unknown;
      } | null;

      if (
        data?.type !== 'UI_CTX_INSPECT_RESPONSE' ||
        data.requestId !== latestRequestId.current ||
        !data.metadata
      ) {
        return;
      }
      const metadata = sanitizeComponentMetadata(data.metadata);
      if (metadata) mergeComponentMetadata(metadata);
      clearMarker();
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (isLocked || useInspectorStore.getState().isSelectPaused) return;
      if (isExtensionElement(e.target)) return;
      if (!(e.target instanceof Element)) return;

      const target = e.target;
      if (target === lastTarget.current) return;
      lastTarget.current = target;

      if (rafId.current !== null) {
        cancelAnimationFrame(rafId.current);
      }

      const clientX = e.clientX;
      const clientY = e.clientY;

      rafId.current = requestAnimationFrame(() => {
        rafId.current = null;
        if (!target.isConnected) return;
        const rect = target.getBoundingClientRect();
        const context = analyzeElement(target);
        setHovered(rect, context, target);
        requestMetadata(target, clientX, clientY);
      });
    };

    const handleClick = (e: MouseEvent) => {
      if (isExtensionElement(e.target)) return;
      if (!(e.target instanceof Element)) return;

      const state = useInspectorStore.getState();
      if (state.isSnappingMode || state.isColorPickerActive || state.isSelectPaused) return;

      e.preventDefault();
      e.stopPropagation();

      const target = e.target;
      if (state.reselectAnnotationId) {
        const rect = target.getBoundingClientRect();
        const context =
          state.selectedElement === target && state.context ? state.context : analyzeElement(target);
        state.rebindAnnotation(
          state.reselectAnnotationId,
          target,
          { top: rect.top, left: rect.left, width: rect.width, height: rect.height },
          context
        );
        return;
      }

      if (state.mode === 'annotate' || e.shiftKey) {
        const rect = target.getBoundingClientRect();
        const context =
          state.selectedElement === target && state.context ? state.context : analyzeElement(target);
        state.setPendingAnnotation({
          element: target,
          rect: { top: rect.top, left: rect.left, width: rect.width, height: rect.height },
          context,
          cursor: { x: e.clientX, y: e.clientY },
        });
        return;
      }

      if (isLocked && state.selectedElement !== target) {
        const rect = target.getBoundingClientRect();
        const context = analyzeElement(target);
        setHovered(rect, context, target);
        requestMetadata(target, e.clientX, e.clientY);
        return;
      }

      setLocked(!isLocked);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.altKey && (e.key === 'p' || e.key === 'P')) {
        const active = getDeepActiveElement();
        if (active && isEditableElement(active)) return;
        e.preventDefault();
        const state = useInspectorStore.getState();
        const next = !state.isSelectPaused;
        state.setSelectPaused(next);
        if (next && state.isLocked) {
          state.setLocked(false);
        }
        return;
      }
      if (e.key === 'Escape') {
        // Let inputs/textareas inside the HUD handle their own Escape.
        const active = getDeepActiveElement();
        if (active && isExtensionElement(active) && isEditableElement(active)) return;

        const state = useInspectorStore.getState();
        if (state.reselectAnnotationId) {
          state.setReselectAnnotationId(null);
        } else if (state.pendingAnnotation) {
          state.setPendingAnnotation(null);
        } else if (state.isSnappingMode) {
          state.setSnappingMode(false);
        } else if (state.isColorPickerActive) {
          state.setColorPickerActive(false);
        } else if (isLocked) {
          setLocked(false);
        } else {
          setActive(false);
        }
        return;
      }

      if (!isLocked || isExtensionElement(e.target) || isEditableElement(getDeepActiveElement())) return;
      const current = useInspectorStore.getState().selectedElement;
      if (!current) return;

      let next: Element | null = null;
      if (e.key === 'ArrowUp' && current.parentElement && current.parentElement !== document.documentElement) {
        next = current.parentElement;
      } else if (e.key === 'ArrowDown' && current.firstElementChild) {
        next = current.firstElementChild;
      }

      if (next && !isExtensionElement(next)) {
        e.preventDefault();
        const rect = next.getBoundingClientRect();
        const context = analyzeElement(next);
        setHovered(rect, context, next);
        requestMetadata(next, rect.left + rect.width / 2, rect.top + rect.height / 2);
      }
    };

    const handleScrollOrResize = () => {
      const state = useInspectorStore.getState();
      if (!state.selectedElement || !state.selectedElement.isConnected || !state.context) return;
      setHovered(state.selectedElement.getBoundingClientRect(), state.context, state.selectedElement);
    };

    window.addEventListener('message', handleBridgeMessage);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    document.addEventListener('mousemove', handleMouseMove, true);
    document.addEventListener('click', handleClick, true);
    document.addEventListener('keydown', handleKeyDown, true);

    return () => {
      if (rafId.current !== null) cancelAnimationFrame(rafId.current);
      clearMarker();
      window.removeEventListener('message', handleBridgeMessage);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
      document.removeEventListener('mousemove', handleMouseMove, true);
      document.removeEventListener('click', handleClick, true);
      document.removeEventListener('keydown', handleKeyDown, true);
      lastTarget.current = null;
      latestRequestId.current = null;
    };
  }, [isActive, isLocked, setHovered, mergeComponentMetadata, setLocked, setActive]);
}
