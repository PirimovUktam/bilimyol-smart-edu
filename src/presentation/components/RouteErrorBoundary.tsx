import { translate as t } from '@/core/locales/useTranslation';
import { resetToHomeWithoutReload } from '@/core/runtime/globalErrorHandlers';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from './Button';
import { SectionState } from './SectionState';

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
    console.error('[RouteErrorBoundary] Unhandled route render failure:', error.message, errorInfo.componentStack);
  }

  private handleGoHome = (): void => {
    this.setState({ failed: false }, () => {
      if (this.props.onGoHome) {
        this.props.onGoHome();
        return;
      }
      if (typeof window !== 'undefined') {
        resetToHomeWithoutReload(window);
      }
    });
  };

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="learning-page space-y-4">
        <SectionState
          kind="error"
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
