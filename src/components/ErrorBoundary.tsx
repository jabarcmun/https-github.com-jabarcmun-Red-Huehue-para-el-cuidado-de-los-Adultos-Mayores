import React, { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'Ocurrió un error inesperado en Red Huehuetéotl.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Red Huehuetéotl ErrorBoundary:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      let friendly = this.state.errorMessage;
      try {
        const parsed = JSON.parse(this.state.errorMessage) as { error?: string; path?: string };
        if (parsed.error) {
          friendly = `Error de sincronización en ${parsed.path || 'base de datos'}: ${parsed.error}`;
        }
      } catch {
        // plain string message
      }

      return (
        <div
          role="alert"
          className="min-h-screen bg-white text-slate-950 flex items-center justify-center p-6"
        >
          <div className="max-w-xl w-full rounded-2xl border-2 border-red-700 bg-red-50 p-8 space-y-5">
            <div className="flex items-center gap-3 text-red-800">
              <AlertTriangle className="w-8 h-8 shrink-0" />
              <h1 className="text-2xl font-bold">Aviso del Sistema Red Huehuetéotl</h1>
            </div>
            <p className="text-lg text-slate-900 leading-relaxed">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 min-h-[52px] px-6 py-3 rounded-xl bg-slate-900 text-white text-lg font-semibold hover:bg-slate-800 transition-colors"
            >
              <RotateCcw className="w-5 h-5" />
              Recargar aplicación
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
