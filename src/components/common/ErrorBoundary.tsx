import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw, RotateCcw } from 'lucide-react';
import { SurakshaBrand } from '@/components/common/SurakshaBrand';
import { Button } from '@/components/ui/button';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[SURAKSHA Uncaught Error Boundary]:', error, errorInfo);
  }

  private handleResetApp = () => {
    try {
      localStorage.clear();
      sessionStorage.clear();
    } catch (e) {
      console.warn('Failed to clear storage on reset:', e);
    }
    window.location.href = '/';
  };

  private handleReload = () => {
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="relative flex min-h-screen w-full items-center justify-center p-4 text-white">
          {/* Glass Card Recovery Frame */}
          <div className="relative w-full max-w-lg rounded-3xl border border-white/20 bg-white/10 p-6 sm:p-8 text-white backdrop-blur-2xl shadow-[0_20px_50px_rgba(0,0,0,0.5)] dark:bg-slate-950/70">
            <div className="flex items-center justify-between border-b border-white/15 pb-4">
              <SurakshaBrand size="md" showUnderline={false} />
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-amber-400/30 bg-amber-500/20 text-amber-300">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </div>
            </div>

            <div className="mt-5 space-y-2">
              <h2 className="text-xl font-semibold tracking-tight text-white">
                Application Recovery
              </h2>
              <p className="text-sm leading-relaxed text-white/75">
                SURAKSHA encountered an unexpected runtime error. This typically occurs if
                previously saved browser state or cached settings conflict with updated
                configurations.
              </p>
            </div>

            {this.state.error && (
              <div className="mt-4 max-h-36 overflow-auto rounded-2xl border border-red-400/30 bg-red-950/40 p-3 text-xs font-mono text-red-200">
                {this.state.error.message || String(this.state.error)}
              </div>
            )}

            <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              <Button
                variant="outline"
                onClick={this.handleReload}
                className="border-white/20 bg-white/10 text-white hover:bg-white/20"
              >
                <RefreshCw className="mr-2 h-4 w-4" />
                Reload Page
              </Button>
              <Button
                onClick={this.handleResetApp}
                className="border border-amber-400/40 bg-amber-600 text-white shadow-md hover:bg-amber-500"
              >
                <RotateCcw className="mr-2 h-4 w-4" />
                Reset app
              </Button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
