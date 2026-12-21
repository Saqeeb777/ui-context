import { Component, type ErrorInfo, type ReactNode } from 'react';
import { useInspectorStore } from '@/store/inspector-store';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // Keep the failure contained inside the shadow root; never crash the host page.
    try {
      console.error('[UI Context Inspector]', error, info);
    } catch {
      // Ignore console failures.
    }
  }

  private handleReset = (): void => {
    try {
      useInspectorStore.getState().setActive(false);
    } catch {
      // Ignore store failures.
    }
    this.setState({ hasError: false });
  };

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children;
    return (
      <div
        data-ui-context-hud="true"
        role="alert"
        className="fixed bottom-4 right-4 z-[2147483647] max-w-xs rounded-2xl border border-bad/35 bg-panel/95 p-3.5 font-sans text-[12px] text-ink shadow-[0_20px_48px_-12px_rgba(0,0,0,0.75)] backdrop-blur-xl"
      >
        <div className="mb-1 text-[12px] font-semibold text-ink">Something went wrong</div>
        <p className="mb-2.5 text-[11px] leading-relaxed text-ink-2">
          The inspector hit an unexpected error. Your page and notes are safe.
        </p>
        <button
          type="button"
          onClick={this.handleReset}
          className="rounded-lg border border-bad/40 bg-bad/15 px-2.5 py-1 text-[11px] font-medium text-bad transition-colors hover:bg-bad/25"
        >
          Restart inspector
        </button>
      </div>
    );
  }
}
