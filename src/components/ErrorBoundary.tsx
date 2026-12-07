import React, { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected application error occurred.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Effa Fashion boundary caught error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF9F6] text-[#0A0A0A] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-black/10 p-8 space-y-4">
            <p className="text-xs uppercase tracking-[0.2em] text-[#B8860B] font-semibold">
              Effa Fashion
            </p>
            <h1 className="font-serif text-3xl font-semibold">
              Something interrupted your session
            </h1>
            <p className="text-sm text-neutral-600 leading-relaxed">
              We safely paused this view to protect your cart and account data. Reload the page to continue browsing.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 bg-[#0A0A0A] text-white text-xs font-medium tracking-wide hover:bg-neutral-800 transition-colors cursor-pointer"
            >
              Reload Storefront
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
