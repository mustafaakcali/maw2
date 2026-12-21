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
    let readableMessage = error.message;
    try {
      const parsed = JSON.parse(error.message) as { error?: string; operationType?: string };
      if (parsed.error) {
        readableMessage = `${parsed.error} (${parsed.operationType || 'operation'})`;
      }
    } catch {
      // keep raw message
    }
    return { hasError: true, message: readableMessage };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught application error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F8FAF9] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8">
            <h2 className="text-xl font-semibold text-slate-900">
              Oturum veya Bağlantı Hatası / Connection Notice
            </h2>
            <p className="mt-3 text-sm text-slate-600 leading-relaxed">
              {this.state.message || 'Beklenmeyen bir hata oluştu. Lütfen sayfayı yenileyin.'}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 px-5 py-2.5 bg-[#0F5C54] text-white text-sm font-medium rounded-lg hover:bg-[#0B4640] transition-colors cursor-pointer"
            >
              Sayfayı Yenile / Reload
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
