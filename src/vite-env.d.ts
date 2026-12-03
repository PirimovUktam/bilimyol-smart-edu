/// <reference types="vite/client" />

declare const __BILIMYOL_VERCEL_ENV__: string | undefined;

declare module 'virtual:bilimyol-lesson-shards' {
  import type { Lesson } from '@/domain/entities/Lesson';
  export function loadDemoLessonShard(lessonId: string): Promise<Lesson | null>;
}
