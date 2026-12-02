import type { ComponentType } from 'react';

export async function withMotionPreferences<Props extends object>(
  View: ComponentType<Props>,
): Promise<ComponentType<Props>> {
  const { MotionConfig } = await import('framer-motion');
  return function AnimatedRoute(props: Props) {
    return (
      <MotionConfig reducedMotion="user">
        <View {...props} />
      </MotionConfig>
    );
  };
}
