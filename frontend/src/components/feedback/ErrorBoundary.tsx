import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Đã xảy ra lỗi không mong muốn trong giao diện.',
    };
  }

  componentDidCatch(error: Error) {
    // Log silently for debugging without breaking UX
    console.error('[ErrorBoundary]', error);
  }

  handleReload = () => {
    this.setState({ hasError: false, errorMessage: '' });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-main-light dark:bg-main-dark p-6">
          <div className="max-w-md w-full bg-surface-light dark:bg-surface-dark rounded-3xl border border-divider-light dark:border-divider-dark shadow-modal p-7 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-[#FFDAD6] dark:bg-rose-950/50 text-[#93000A] dark:text-rose-300 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="font-display text-lg font-bold text-orbi-ink dark:text-[#F5F1EB]">
                Ôi! Có sự cố hiển thị
              </h2>
              <p className="text-xs text-orbi-muted dark:text-[#B5ABA1] leading-relaxed">
                {this.state.errorMessage}
              </p>
            </div>
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-orbi-primary hover:bg-orbi-primary-hover text-white text-sm font-semibold transition-colors shadow-xs cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Tải lại trang
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
