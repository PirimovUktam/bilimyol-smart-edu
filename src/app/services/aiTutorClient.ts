import { GeminiAIServiceError, GeminiAITutorService } from '@/data/services/GeminiAITutorService';

export { GeminiAIServiceError };

/**
 * Shared application-scoped Yo‘lchi AI client instance, eliminating duplicate
 * per-view service instantiations in feature components.
 */
export const aiTutorClient = new GeminiAITutorService();
