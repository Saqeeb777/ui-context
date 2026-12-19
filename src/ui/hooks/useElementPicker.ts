import { useEffect, useRef } from 'react';
import { useInspectorStore } from '@/store/inspector-store';
import { analyzeElement } from '@/core/analyzers/typography';
import { isExtensionElement } from '@/utils/dom';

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

  useEffect(() => {
    if (!isActive) return;

    const handleBridgeMessage = (event: MessageEvent) => {
      if (event.source !== window) return;
      const data = event.data as {
        type?: string;
        requestId?: string;
        metadata?: {
          framework?: 'react' | 'vue' | 'dom';
          componentName?: string;
          filePath?: string;
          lineNumber?: number;
        };
      } | null;

      if (
        data?.type === 'UI_CTX_INSPECT_RESPONSE' &&
        data.requestId === latestRequestId.current &&
        data.metadata
      ) {
        mergeComponentMetadata(data.metadata);
      }
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (isLocked) return;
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
        const rect = target.getBoundingClientRect();
        const context = analyzeElement(target);
        const rawText = target.textContent?.trim().replace(/\s+/g, ' ');
        if (rawText) {
          context.textSnippet = rawText.length > 140 ? `${rawText.slice(0, 140)}…` : rawText;
        }
        const sectionEl = target.closest('section, article, main, header, footer');
        const heading = sectionEl?.querySelector('h1, h2, h3, h4');
        const headingText = heading?.textContent?.trim().replace(/\s+/g, ' ');
        if (headingText) {
          context.section = headingText.length > 80 ? `${headingText.slice(0, 80)}…` : headingText;
        }
        const prevText = target.previousElementSibling?.textContent?.trim().replace(/\s+/g, ' ');
        if (prevText) {
          context.nearbyText = prevText.length > 60 ? `${prevText.slice(0, 60)}…` : prevText;
        }
        setHovered(rect, context, target);

        const requestId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        latestRequestId.current = requestId;
        window.postMessage(
          { type: 'UI_CTX_INSPECT_REQUEST', requestId, x: clientX, y: clientY },
          window.location.origin
        );
      });
    };

    const handleClick = (e: MouseEvent) => {
      if (isExtensionElement(e.target)) return;
      e.preventDefault();
      e.stopPropagation();

      const state = useInspectorStore.getState();
      if (state.mode === 'annotate' || e.shiftKey) {
        const target = e.target as Element;
        const rect = target.getBoundingClientRect();
        const context = state.context ?? analyzeElement(target);
        state.setPendingAnnotation({
          element: target,
          rect: { top: rect.top, left: rect.left, width: rect.width, height: rect.height },
          context,
        });
        return;
      }

      setLocked(!isLocked);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isLocked) {
          setLocked(false);
        } else {
          setActive(false);
        }
        return;
      }

      if (!isLocked || isExtensionElement(e.target)) return;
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

        const requestId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        latestRequestId.current = requestId;
        window.postMessage(
          {
            type: 'UI_CTX_INSPECT_REQUEST',
            requestId,
            x: rect.left + rect.width / 2,
            y: rect.top + rect.height / 2,
          },
          window.location.origin
        );
      }
    };

    const handleScrollOrResize = () => {
      if (!isLocked) return;
      const state = useInspectorStore.getState();
      if (!state.selectedElement || !state.context) return;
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
      window.removeEventListener('message', handleBridgeMessage);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
      document.removeEventListener('mousemove', handleMouseMove, true);
      document.removeEventListener('click', handleClick, true);
      document.removeEventListener('keydown', handleKeyDown, true);
      lastTarget.current = null;
    };
  }, [isActive, isLocked, setHovered, mergeComponentMetadata, setLocked, setActive]);
}
