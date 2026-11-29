import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props { children: React.ReactNode; label?: string; onReset?: () => void }
interface State { error: Error | null }

/** Keeps the shell alive when one page fails: shows the error and a retry instead of a blank screen. */
export class ErrorBoundary extends React.Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error(`[AUTOGET] ${this.props.label || 'Page'} failed`, error, info.componentStack);
  }

  reset = () => {
    this.setState({ error: null });
    this.props.onReset?.();
  };

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="mx-auto mt-16 flex max-w-md flex-col items-center gap-3 rounded-2xl border border-slate-800 bg-[#12151A] p-8 text-center">
        <AlertTriangle className="size-6 text-amber-300" />
        <h2 className="text-base font-semibold text-white">{this.props.label || 'This page'} could not load</h2>
        <p className="text-xs leading-relaxed text-slate-400">{this.state.error.message || 'Unexpected error.'} The rest of the app still works.</p>
        <button type="button" onClick={this.reset}
          className="mt-1 inline-flex h-9 items-center gap-2 rounded-[10px] border border-slate-700 bg-slate-900 px-3.5 text-[13px] font-semibold text-slate-100 transition-colors hover:border-slate-600">
          <RotateCcw className="size-4" /> Try again
        </button>
      </div>
    );
  }
}
