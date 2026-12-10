import { translate as t } from '@/core/locales/useTranslation';
import { AppLogger } from '@/core/runtime/appLogger';
import { resetToHomeWithoutReload } from '@/core/runtime/globalErrorHandlers';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from './Button';
import { SectionState } from './SectionState';

interface AppErrorBoundaryProps {
  children: ReactNode;
}

interface AppErrorBoundaryState {
  failed: boolean;
}

export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): AppErrorBoundaryState {
    return { failed: true };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    AppLogger.error('AppErrorBoundary', `Unhandled root shell error (${errorInfo.componentStack?.slice(0, 120) ?? 'no-stack'})`, error);
  }

  private handleGoHome = (): void => {
    if (typeof window !== 'undefined') {
      resetToHomeWithoutReload(window);
    }
    this.setState({ failed: false });
  };

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="min-h-screen bg-canvas px-4 py-10 text-ink">
        <div className="learning-page mx-auto max-w-xl space-y-4">
          <SectionState
            kind="error"
            headingLevel="h1"
            title={t('shell.openFailed')}
            description={t('shell.reloadDescription')}
            onRetry={() => window.location.reload()}
          />
          <div className="flex justify-center">
            <Button
              type="button"
              className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              onClick={this.handleGoHome}
            >
              {t('shell.backHome')}
            </Button>
          </div>
        </div>
      </div>
    );
  }
}
