import { translate as t } from '@/core/locales/useTranslation';
import { Component, type ReactNode } from 'react';
import { SectionState } from './SectionState';

function safeErrorLocation(error: Error): string {
  const location = error.stack?.split('\n').find((line) => line.includes('/src/'));
  if (!location) return 'unknown source';
  return location.replace(/^\s*at\s+/, '').trim().slice(0, 180);
}

export class RouteErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    if (import.meta.env.DEV) {
      console.error('Route rendering failed:', error.name, error.message.split('\n')[0].slice(0, 180), safeErrorLocation(error));
    }
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="learning-page">
        <SectionState kind="error" title={t('shell.openFailed')}
          description={t('shell.reloadDescription')}
          onRetry={() => window.location.reload()} />
      </div>
    );
  }
}
