import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ComputerLiteracyMotion } from '@/features/lesson/ComputerLiteracyMotion';
import curriculum from '../../content/computer-literacy/published.json';
import motion from '../../content/computer-literacy/motion.json';

describe('computer literacy educational motion', () => {
  it('maps nine fully explained processes to real teaching lessons', () => {
    const lessonIds = new Set(curriculum.modules.flatMap((module) => module.lessons.map((lesson) => lesson.id)));
    expect(motion.sequences).toHaveLength(9);
    expect(new Set(motion.sequences.map((sequence) => sequence.id)).size).toBe(9);
    for (const sequence of motion.sequences) {
      expect(lessonIds.has(sequence.lessonId)).toBe(true);
      expect(sequence.steps.length).toBeGreaterThanOrEqual(3);
      for (const step of sequence.steps) {
        expect(step.values).toHaveLength(sequence.nodes.length);
        expect(step.activeNode).toBeGreaterThanOrEqual(0);
        expect(step.activeNode).toBeLessThan(sequence.nodes.length);
        expect(step.detail.length).toBeGreaterThan(35);
      }
    }
  });

  it('renders explicit playback controls and the entire text walkthrough before scripting', () => {
    const html = renderToStaticMarkup(<ComputerLiteracyMotion lessonId="lesson_computer_01_04" />);
    expect(motion.sequences.filter((sequence) => sequence.lessonId === 'lesson_computer_01_04')).toHaveLength(2);
    expect(html).toContain('CPU oddiy hisobni qanday bajaradi?');
    expect(html).toContain('RAM va SSD: saqlashning farqi');
    expect(html).toContain('Ijro etish');
    expect(html).toContain('Oldingi bosqich');
    expect(html).toContain('Keyingi bosqich');
    expect(html).toContain('Boshidan');
    expect(html).toContain('Barcha bosqichlarni o‘qish');
    expect(html).toContain('RAMdagi vaqtinchalik ish ma’lumoti yo‘qoladi');
    expect(html).toContain('motion-safe:transition-transform');
    expect(renderToStaticMarkup(<ComputerLiteracyMotion lessonId="lesson_math_starter" />)).toBe('');
  });
});
