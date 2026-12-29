import type { CefrLevelId, Question } from '@/domain/entities/Question';

export interface PlacementQuestionMeta {
  id: string;
  courseId: string;
  skillId: string;
  difficulty?: Question['difficulty'];
  cefrLevel?: CefrLevelId;
  media?: Question['media'];
  textRu?: string;
  contextSnippet?: string;
  formulaLatex?: string;
  audioSimText?: string;
  audioSimSpeaker?: string;
}

let cachedPlacementMeta: Promise<Record<string, PlacementQuestionMeta[]>> | null = null;

export async function loadPlacementMetadataByCourse(): Promise<Record<string, PlacementQuestionMeta[]>> {
  if (!cachedPlacementMeta) {
    cachedPlacementMeta = import('../../../content/placement-metadata.json').then(
      (mod) => (mod.default ?? mod) as unknown as Record<string, PlacementQuestionMeta[]>,
    );
  }
  return cachedPlacementMeta;
}
