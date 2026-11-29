import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let readable = 'Ocurrió un error inesperado al cargar la aplicación.';
    if (error?.message) {
      try {
        const parsed = JSON.parse(error.message);
        if (parsed?.error) {
          readable =
            typeof parsed.error === 'string' &&
            parsed.error.includes('Missing or insufficient permissions')
              ? 'No tienes permisos suficientes en Firebase para realizar esta acción.'
              : parsed.error;
        }
      } catch {
        readable = error.message;
      }
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('ErrorBoundary:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#fbf9f2] px-4 py-10 text-[#1b1c18]">
          <div className="w-full max-w-md rounded-3xl border border-[#e4dec3] bg-[#fcfbf7] p-8 text-center elevation-card">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#ffdad6]/70 text-[#a83b2e]">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h1 className="font-heritage mt-4 text-2xl font-semibold text-[#1b1c18]">
              Se interrumpió la operación
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#444840]">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#334529] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#27361f]"
            >
              <RefreshCw className="h-4 w-4" />
              Recargar aplicación
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
