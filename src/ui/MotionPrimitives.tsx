import { AnimatePresence, motion } from 'framer-motion';
import { EASE_ACCORDION, SPRING_LAYOUT, SPRING_PILL } from './motionTokens';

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
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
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
 * 同一个 layoutGroupId 下的选中底块以弹簧惯性在按钮间平滑滑行，杜绝生硬闪切。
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
        : 'bg-white shadow-[0_1px_3px_rgba(0,0,0,0.08),0_1px_1px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.04]';

  const textColor = active
    ? variant === 'white'
      ? 'text-zinc-950'
      : 'text-white'
    : 'text-zinc-600 hover:text-zinc-900';

  return (
    <button
      type="button"
      role={role}
      aria-selected={ariaSelected}
      onClick={onClick}
      className={`relative inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors select-none active:scale-[0.985] ${textColor} ${className}`}
    >
      {active && (
        <motion.span
          layoutId={layoutGroupId}
          transition={SPRING_PILL}
          className={`absolute inset-0 rounded-lg ${pillColor}`}
        />
      )}
      <span className="relative z-10 inline-flex items-center gap-1.5">{children}</span>
    </button>
  );
}

/**
 * 4. 可随时打断接续的无抖动高度展开容器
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
  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={EASE_ACCORDION}
          className={`overflow-hidden ${className}`}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
