import type { Transition } from 'framer-motion';

/**
 * 统一苹果级丝滑动效物理参数（遵循 ui-ux-standard：快、轻、连贯、可随时打断接续、零多余弹跳）
 */

// 卡片列表重排、解锁升位、归档下沉的 FLIP 位移弹簧（临界阻尼，无拖沓回弹）
export const SPRING_LAYOUT: Transition = {
  type: 'spring',
  stiffness: 460,
  damping: 37,
  mass: 0.78,
};

// 高频分段开关（Tab / 横竖版 / 双流对比 / 口径切换）的共享滑块弹簧（极速跟手）
export const SPRING_PILL: Transition = {
  type: 'spring',
  stiffness: 560,
  damping: 40,
  mass: 0.6,
};

// 手风琴展开、内嵌警告条、视频跳帧窗与企微回执气泡的高度包络曲线（Apple Quintic Out）
export const EASE_ACCORDION: Transition = {
  duration: 0.24,
  ease: [0.22, 1, 0.36, 1],
};

// 模态窗与悬浮控制台面板的微缩放入场/退场弹簧
export const SPRING_MODAL: Transition = {
  type: 'spring',
  stiffness: 450,
  damping: 35,
  mass: 0.75,
};

// 侧边抽屉与移动端可拖拽半屏 Sheet 的滑入/滑出物理曲线
export const SPRING_SHEET: Transition = {
  type: 'spring',
  stiffness: 420,
  damping: 38,
  mass: 0.84,
};

// 舞台切换与级联卡片进场曲线
export const EASE_STAGE: Transition = {
  duration: 0.28,
  ease: [0.16, 1, 0.3, 1],
};

// 尊重系统减少动态效果偏好的编程滚动行为
export function getPreferredScrollBehavior(): ScrollBehavior {
  if (
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  ) {
    return 'auto';
  }
  return 'smooth';
}
