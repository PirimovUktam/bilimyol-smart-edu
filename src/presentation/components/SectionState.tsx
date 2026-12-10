import { useTranslation } from '@/core/locales/useTranslation';
import { AlertCircle, BookOpen, LoaderCircle } from 'lucide-react';
import { Button } from './Button';

interface SectionStateProps {
  title: string;
  description?: string;
  kind?: 'loading' | 'error' | 'empty';
  headingLevel?: 'h1' | 'h2' | 'p';
  onRetry?: () => void;
}

export function SectionState({ title, description, kind = 'empty', headingLevel = 'p', onRetry }: SectionStateProps) {
  const { t } = useTranslation();
  const Icon = kind === 'loading' ? LoaderCircle : kind === 'error' ? AlertCircle : BookOpen;
  const TitleTag = headingLevel;
  return (
    <div
      role={kind === 'error' ? 'alert' : 'status'}
      className="rounded-card border border-hairline bg-paper px-5 py-7 text-center"
    >
      <Icon aria-hidden="true" className={kind === 'loading'
        ? 'mx-auto mb-3 size-6 animate-spin text-brand motion-reduce:animate-none'
        : 'mx-auto mb-3 size-6 text-brand'} />
      <TitleTag className="font-bold text-ink">{title}</TitleTag>
      {description && <p className="mt-1 text-sm text-slatefine">{description}</p>}
      {onRetry && <Button type="button" variant="outline" className="mt-4" onClick={onRetry}>{t('courses.retry')}</Button>}
    </div>
  );
}
