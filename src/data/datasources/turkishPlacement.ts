import placementJson from '../../../content/turkish/placement-questions.json';
import type { Question } from '@/domain/entities/Question';

export const TURKISH_PLACEMENT_QUESTIONS: Question[] = placementJson as unknown as Question[];
