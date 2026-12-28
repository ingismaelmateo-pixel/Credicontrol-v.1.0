import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Button } from './ui/button';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Ocurrió un error inesperado al renderizar la aplicación.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('App ErrorBoundary caught:', error, info);
  }

  handleReload = (): void => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      let friendly = 'Ocurrió un problema inesperado. Intenta recargar la página.';
      if (this.state.message.includes('Quota exceeded')) {
        friendly =
          'Se alcanzó temporalmente el límite de solicitudes de la base de datos. Intenta nuevamente en unos minutos.';
      } else if (
        this.state.message.includes('Missing or insufficient permissions') ||
        this.state.message.includes('row-level security')
      ) {
        friendly =
          'No tienes permisos suficientes para acceder a este recurso. Verifica tu sesión e intenta nuevamente.';
      }
      return (
        <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 text-red-600">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h1 className="text-lg font-semibold text-slate-900">Algo salió mal</h1>
            <p className="mt-2 text-sm text-slate-600">{friendly}</p>
            <Button onClick={this.handleReload} className="mt-6">
              <RotateCcw className="h-4 w-4" />
              Recargar aplicación
            </Button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
