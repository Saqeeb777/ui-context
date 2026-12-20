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
        className="fixed bottom-4 right-4 z-[2147483647] rounded-xl border border-rose-500/40 bg-zinc-950/95 p-3 text-xs text-zinc-100 shadow-2xl backdrop-blur-xl"
      >
        <div className="mb-2 font-medium text-rose-300">UI Context Inspector hit an error</div>
        <button
          type="button"
          onClick={this.handleReset}
          className="rounded-md bg-rose-500/20 px-2.5 py-1 text-[11px] font-medium text-rose-200 ring-1 ring-rose-400/30 hover:bg-rose-500/30"
        >
          Reset Inspector
        </button>
      </div>
    );
  }
}
