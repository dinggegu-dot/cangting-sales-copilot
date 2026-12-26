import type { Transition } from 'framer-motion';

/**
 * 统一苹果级丝滑动效物理参数（遵循 ui-ux-standard：快、轻、连贯、可随时打断接续、零多余弹跳）
 */

// 卡片列表重排、解锁升位、归档下沉的 FLIP 位移弹簧（丝滑流体阻尼，不僵硬不回弹）
export const SPRING_LAYOUT: Transition = {
  type: 'spring',
  stiffness: 380,
  damping: 35,
  mass: 0.75,
};

// 高频分段开关（Tab / 横竖版 / 双流对比 / 口径切换 / 冲突打点）的共享滑块弹簧（极速跟手）
export const SPRING_PILL: Transition = {
  type: 'spring',
  stiffness: 520,
  damping: 38,
  mass: 0.58,
};

// 图标态变（复制 -> 勾、锁 -> 解锁）的微弹簧
export const SPRING_ICON: Transition = {
  type: 'spring',
  stiffness: 560,
  damping: 30,
  mass: 0.5,
};

// 内嵌动态列表项（踩雷提示条）高度包络曲线（Apple Quintic Out）
export const EASE_ACCORDION: Transition = {
  duration: 0.24,
  ease: [0.16, 1, 0.3, 1],
};

// 模态窗与悬浮控制台面板的微缩放入场/退场弹簧
export const SPRING_MODAL: Transition = {
  type: 'spring',
  stiffness: 440,
  damping: 34,
  mass: 0.72,
};

// 侧边抽屉与移动端可拖拽半屏 Sheet 的滑入/滑出物理曲线
export const SPRING_SHEET: Transition = {
  type: 'spring',
  stiffness: 410,
  damping: 38,
  mass: 0.82,
};

// 舞台切换与级联卡片进场曲线
export const EASE_STAGE: Transition = {
  duration: 0.26,
  ease: [0.16, 1, 0.3, 1],
};

// 尊重系统减少动态效果偏好
export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  );
}

export function getPreferredScrollBehavior(): ScrollBehavior {
  return prefersReducedMotion() ? 'auto' : 'smooth';
}

// 记录每个滚动容器当前进行中的编程平滑滚动取消函数，确保连续点击无缝接续、用户滚轮/触摸 0ms 夺回控制权
const activeScrollCancels = new WeakMap<Element, () => void>();

function findScrollableAncestor(el: HTMLElement): HTMLElement | null {
  let node: HTMLElement | null = el.parentElement;
  while (node && node !== document.body && node !== document.documentElement) {
    const style = window.getComputedStyle(node);
    const overflowY = style.overflowY;
    if ((overflowY === 'auto' || overflowY === 'scroll') && node.scrollHeight > node.clientHeight) {
      return node;
    }
    node = node.parentElement;
  }
  return (document.scrollingElement as HTMLElement | null) ?? null;
}

export interface SmoothScrollOptions {
  mode?: 'comfortable' | 'center';
  topMargin?: number;
  bottomMargin?: number;
  durationMs?: number;
}

/**
 * 可随时被用户触摸板/滚轮/手指 0ms 打断的 Apple Quintic-Out 丝滑滚动定位器：
 * 彻底解决原生 scrollIntoView({ behavior: 'smooth' }) 锁死滚轮惯性、连续触发卡顿的问题。
 */
export function smoothScrollToElement(
  targetEl: HTMLElement | null | undefined,
  options: SmoothScrollOptions = {},
): void {
  if (!targetEl || typeof window === 'undefined') return;

  const scroller = findScrollableAncestor(targetEl);
  if (!scroller) return;

  const mode = options.mode ?? 'comfortable';
  const topMargin = options.topMargin ?? 20;
  const bottomMargin = options.bottomMargin ?? 96;
  const durationMs = options.durationMs ?? 260;

  const isRootScroller =
    scroller === document.scrollingElement ||
    scroller === document.documentElement ||
    scroller === document.body;

  const scrollerRect = isRootScroller
    ? { top: 0, bottom: window.innerHeight, height: window.innerHeight }
    : scroller.getBoundingClientRect();
  const targetRect = targetEl.getBoundingClientRect();

  let delta = 0;
  if (mode === 'center') {
    const targetCenter = targetRect.top + targetRect.height / 2;
    const scrollerCenter = scrollerRect.top + scrollerRect.height / 2;
    delta = targetCenter - scrollerCenter;
  } else {
    if (targetRect.top < scrollerRect.top + topMargin) {
      delta = targetRect.top - (scrollerRect.top + topMargin);
    } else if (targetRect.bottom > scrollerRect.bottom - bottomMargin) {
      const desiredBottomDelta = targetRect.bottom - (scrollerRect.bottom - bottomMargin);
      // 若卡片比视口还高，优先保证卡片头部完整落在舒适顶距处
      const maxTopDelta = targetRect.top - (scrollerRect.top + topMargin);
      delta = Math.min(desiredBottomDelta, Math.max(0, maxTopDelta));
    }
  }

  if (Math.abs(delta) < 2) return;

  // 取消同一容器上一段未结束的动画，直接从当前实时 scrollTop 丝滑接续
  activeScrollCancels.get(scroller)?.();

  const startTop = scroller.scrollTop;
  const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
  const destinationTop = Math.min(maxScroll, Math.max(0, startTop + delta));
  const actualChange = destinationTop - startTop;

  if (Math.abs(actualChange) < 2) return;

  if (prefersReducedMotion()) {
    scroller.scrollTop = destinationTop;
    return;
  }

  let rafId = 0;
  let cancelled = false;
  const startTime = performance.now();

  const cleanup = () => {
    if (cancelled) return;
    cancelled = true;
    if (rafId) window.cancelAnimationFrame(rafId);
    scroller.removeEventListener('wheel', cleanup);
    scroller.removeEventListener('touchstart', cleanup);
    scroller.removeEventListener('pointerdown', cleanup);
    if (activeScrollCancels.get(scroller) === cleanup) {
      activeScrollCancels.delete(scroller);
    }
  };

  scroller.addEventListener('wheel', cleanup, { passive: true, once: true });
  scroller.addEventListener('touchstart', cleanup, { passive: true, once: true });
  scroller.addEventListener('pointerdown', cleanup, { passive: true, once: true });
  activeScrollCancels.set(scroller, cleanup);

  const step = (now: number) => {
    if (cancelled) return;
    const elapsed = now - startTime;
    const t = Math.min(1, elapsed / durationMs);
    // Apple Quintic-Out: 初段迅速响应，末段如羽毛般无顿挫停靠
    const eased = 1 - Math.pow(1 - t, 5);
    scroller.scrollTop = startTop + actualChange * eased;

    if (t < 1) {
      rafId = window.requestAnimationFrame(step);
    } else {
      cleanup();
    }
  };

  rafId = window.requestAnimationFrame(step);
}
