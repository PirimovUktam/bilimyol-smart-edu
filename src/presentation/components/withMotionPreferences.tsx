import type { ComponentType } from 'react';

/**
 * Motion preference wrapper retained for route-level compatibility.
 * Motion-heavy surfaces (`DemoShowcaseView`, `YolchiAIChatView`) apply
 * `<MotionConfig reducedMotion="user">` directly inside their own chunks so
 * CSS-animated views like `InteractiveLessonView` do not stall Slow-4G LCP on
 * downloading `framer-motion`.
 */
export async function withMotionPreferences<Props extends object>(
  View: ComponentType<Props>,
): Promise<ComponentType<Props>> {
  return View;
}
