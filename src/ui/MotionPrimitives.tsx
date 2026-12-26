import { useLayoutEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { SPRING_ICON, SPRING_LAYOUT, SPRING_PILL } from './motionTokens';

/**
 * 1. 数字滚动微动效：当待办数（如 9 -> 6 -> 0）变化时，数字沿垂直方向轻快翻滚替换
 */
export function RollingCounter({
  value,
  className = '',
}: {
  value: number | string;
  className?: string;
}) {
  return (
    <span className={`relative inline-flex overflow-hidden align-baseline ${className}`}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={String(value)}
          initial={{ y: 10, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -10, opacity: 0 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="inline-block tabular-nums"
        >
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/**
 * 2. 环形进度微指示器：随已完成事项比例丝滑推进圆弧
 */
export function TactileProgressRing({
  done,
  total,
}: {
  done: number;
  total: number;
}) {
  const size = 22;
  const stroke = 2.4;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const ratio = total > 0 ? Math.min(1, Math.max(0, done / total)) : 0;
  const offset = circumference * (1 - ratio);

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      aria-hidden="true"
      className="-rotate-90 shrink-0"
    >
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="rgba(24,24,27,0.1)"
        strokeWidth={stroke}
      />
      <motion.circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke={ratio >= 1 ? '#059669' : '#18181b'}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={circumference}
        animate={{ strokeDashoffset: offset }}
        transition={SPRING_LAYOUT}
      />
    </svg>
  );
}

/**
 * 3. 原生共享滑块分段开关项（Sliding Segmented Pill）：
 * - 外层 .no-tactile 保证 layoutId 测量框不受按钮整体缩放干扰；
 * - layoutDependency={active} 隔离父级卡片位移，杜绝嵌套弹簧漂移；
 * - 内层文字按压微缩 + 未选中态柔和悬停底色，兼顾极致跟手与精准滑移。
 */
export function SlidingTabButton({
  active,
  onClick,
  layoutGroupId,
  variant = 'white',
  role,
  ariaSelected,
  className = '',
  children,
}: {
  active: boolean;
  onClick: () => void;
  layoutGroupId: string;
  variant?: 'white' | 'dark' | 'danger';
  role?: 'tab';
  ariaSelected?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const pillColor =
    variant === 'danger'
      ? 'bg-rose-600 shadow-sm'
      : variant === 'dark'
        ? 'bg-zinc-950 shadow-sm'
        : 'bg-white shadow-[0_1px_3px_rgba(0,0,0,0.08),0_1px_1px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.045]';

  const textColor = active
    ? variant === 'white'
      ? 'text-zinc-950'
      : 'text-white'
    : 'text-zinc-600 hover:bg-black/[0.035] hover:text-zinc-950';

  return (
    <button
      type="button"
      role={role}
      aria-selected={ariaSelected}
      onClick={onClick}
      className={`no-tactile group/tab relative inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors duration-150 select-none ${textColor} ${className}`}
    >
      {active && (
        <motion.span
          layoutId={layoutGroupId}
          layoutDependency={active}
          transition={SPRING_PILL}
          className={`absolute inset-0 rounded-lg ${pillColor}`}
        />
      )}
      <span className="relative z-10 inline-flex items-center gap-1.5 transition-transform duration-100 ease-out group-active/tab:scale-[0.965]">
        {children}
      </span>
    </button>
  );
}

/**
 * 4. 按钮内图标与文案微弹簧态变（例如：复制 -> ✓ 已复制、锁 -> 解锁、试听 -> 停止）
 */
export function SpringMorphContent({
  stateKey,
  className = '',
  children,
}: {
  stateKey: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span className="relative inline-flex items-center justify-center">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={stateKey}
          initial={{ opacity: 0, scale: 0.86, y: 2 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.86, y: -2 }}
          transition={SPRING_ICON}
          className={`inline-flex items-center gap-1.5 ${className}`}
        >
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/**
 * 5. 120fps 零重排、零卸载闪烁、可随时中途反向接续的 CSS Grid 高度展开容器：
 * - 常驻 0fr 外壳确保首次条件展开同样具备完整 0fr -> 1fr 丝滑动画；
 * - 关闭期间自动缓存最后有效内容直至 0fr 动画落定，消除条件渲染首帧空白瞬跳；
 * - useLayoutEffect 同步维护原生 inert 并在收起前安全释放内部残留焦点。
 */
export function SmoothExpand({
  show,
  children,
  className = '',
}: {
  show: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const lastTruthyChildrenRef = useRef<React.ReactNode>(null);

  if (show && children) {
    lastTruthyChildrenRef.current = children;
  }

  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    if (!show && typeof document !== 'undefined' && el.contains(document.activeElement)) {
      (document.activeElement as HTMLElement | null)?.blur?.();
    }
    el.inert = !show;
  }, [show]);

  const effectiveChildren = children || lastTruthyChildrenRef.current;

  return (
    <div
      ref={wrapRef}
      data-open={show ? 'true' : 'false'}
      onTransitionEnd={(e) => {
        if (!show && e.target === e.currentTarget && !children) {
          lastTruthyChildrenRef.current = null;
        }
      }}
      className={`grid-collapse ${!show ? 'pointer-events-none select-none' : ''} ${className}`}
    >
      <div className="grid-collapse-inner">{effectiveChildren}</div>
    </div>
  );
}
