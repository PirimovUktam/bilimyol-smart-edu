import { translate as t } from '@/core/locales/useTranslation';
import { AppLogger } from '@/core/runtime/appLogger';
import { resetToHomeWithoutReload } from '@/core/runtime/globalErrorHandlers';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from './Button';
import { SectionState } from './SectionState';

function safeErrorLocation(error: Error): string {
  const location = error.stack?.split('\n').find((line) => line.includes('/src/'));
  if (!location) return 'unknown source';
  return location.replace(/^\s*at\s+/, '').trim().slice(0, 180);
}

interface RouteErrorBoundaryProps {
  children: ReactNode;
  onGoHome?: () => void;
}

interface RouteErrorBoundaryState {
  failed: boolean;
}

export class RouteErrorBoundary extends Component<RouteErrorBoundaryProps, RouteErrorBoundaryState> {
  state: RouteErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): RouteErrorBoundaryState {
    return { failed: true };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    AppLogger.error('RouteErrorBoundary', `Unhandled route render failure at ${safeErrorLocation(error)} (${errorInfo.componentStack?.slice(0, 120) ?? 'no-stack'})`, error);
  }

  private handleGoHome = (): void => {
    if (this.props.onGoHome) {
      this.props.onGoHome();
    } else if (typeof window !== 'undefined') {
      resetToHomeWithoutReload(window);
    }
    this.setState({ failed: false });
  };

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="learning-page space-y-4">
        <SectionState
          kind="error"
          headingLevel="h1"
          title={t('shell.openFailed')}
          description={t('shell.reloadDescription')}
          onRetry={() => window.location.reload()}
        />
        <div className="flex justify-center">
          <Button type="button" onClick={this.handleGoHome}>
            {t('shell.backHome')}
          </Button>
        </div>
      </div>
    );
  }
}
