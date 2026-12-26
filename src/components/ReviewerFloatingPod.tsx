import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BookOpen,
  ChevronDown,
  Cpu,
  GraduationCap,
  KeyRound,
  RotateCcw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { SPRING_MODAL } from '../ui/motionTokens';

interface ReviewerFloatingPodProps {
  hasApiKey: boolean;
  modelName: string;
  xrayEnabled: boolean;
  onToggleXray: () => void;
  onOpenByok: () => void;
  onWipeApiKey: () => void;
  onOpenDesign: () => void;
  onReplayIntro: () => void;
}

/**
 * 面向面试评审官的独立悬浮控制台：
 * 将“填自备 DeepSeek Key / 架构 X 光透视 / 设计迭代复盘”从林可的日常业务界面彻底剥离，
 * 既让林可的主界面保持零工程黑话的苹果级纯净度，又让评审官随时一键触达全部深度能力。
 */
export function ReviewerFloatingPod({
  hasApiKey,
  modelName,
  xrayEnabled,
  onToggleXray,
  onOpenByok,
  onWipeApiKey,
  onOpenDesign,
  onReplayIntro,
}: ReviewerFloatingPodProps) {
  const [open, setOpen] = useState(false);
  const podRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onPointerDown = (e: MouseEvent) => {
      if (podRef.current && !podRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onPointerDown);
    };
  }, [open]);

  return (
    <div ref={podRef} className="fixed right-4 bottom-4 z-40 flex flex-col items-end print:hidden">
      <AnimatePresence>
        {open && (
          <motion.div
            key="reviewer-pod-panel"
            initial={{ opacity: 0, scale: 0.94, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={SPRING_MODAL}
            style={{ transformOrigin: 'bottom right' }}
            role="dialog"
            aria-label="面试评审控制台"
            className="mb-2.5 w-[310px] overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950/98 p-4 text-xs text-zinc-200 shadow-2xl backdrop-blur sm:w-[340px]"
          >
          <div className="flex items-center justify-between border-b border-zinc-800 pb-2.5">
            <div className="flex items-center gap-1.5 font-semibold text-white">
              <GraduationCap className="h-4 w-4 text-amber-400" />
              <span>评审官透视与满血 AI 控制台</span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              aria-label="收起评审控制台"
            >
              <ChevronDown className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 space-y-2.5">
            {/* 1. 零风险自备 DeepSeek API Key 入口 */}
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/90 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-semibold text-white">
                  <KeyRound className="h-3.5 w-3.5 text-amber-400" />
                  {hasApiKey ? `已直连：${modelName}` : '体验满血实时大模型'}
                </span>
                {hasApiKey && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                    内存运行中
                  </span>
                )}
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
                <ShieldCheck className="mr-1 inline h-3 w-3 text-emerald-400" />
                填入您自备的 DeepSeek Key 解锁任意复杂口语自由推理；<strong>纯当前页内存 HTTPS 直连官方接口，绝不落盘或经第三方服务器</strong>。
              </p>
              <div className="mt-2.5 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onOpenByok();
                  }}
                  className="flex-1 rounded-lg bg-white px-2.5 py-1.5 text-center text-[11.5px] font-semibold text-zinc-950 hover:bg-zinc-200"
                >
                  {hasApiKey ? '管理 / 测试连接' : '安全填入 API Key'}
                </button>
                {hasApiKey && (
                  <button
                    type="button"
                    onClick={onWipeApiKey}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-medium text-rose-300 hover:bg-rose-500/25"
                  >
                    <Trash2 className="h-3 w-3" />
                    销毁
                  </button>
                )}
              </div>
            </div>

            {/* 2. 四层架构 X 光透视开关 */}
            <button
              type="button"
              aria-pressed={xrayEnabled}
              onClick={onToggleXray}
              className={`tactile-btn flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left ${
                xrayEnabled
                  ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
                  : 'border-zinc-800 bg-zinc-900/70 text-zinc-200 hover:bg-zinc-800'
              }`}
            >
              <span className="flex items-center gap-2 font-medium">
                <Cpu className="h-3.5 w-3.5 text-emerald-400" />
                <span>卡片四层架构 X 光透视</span>
              </span>
              <span className="rounded-md bg-zinc-800 px-2 py-0.5 font-mono text-[10.5px]">
                {xrayEnabled ? '已开启' : '开启'}
              </span>
            </button>

            {/* 3. 设计思考与开场回放 */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenDesign();
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900/70 px-2.5 py-2 font-medium text-zinc-200 hover:bg-zinc-800"
              >
                <BookOpen className="h-3.5 w-3.5 text-zinc-400" />
                设计 & 迭代说明
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onReplayIntro();
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900/70 px-2.5 py-2 font-medium text-zinc-200 hover:bg-zinc-800"
              >
                <RotateCcw className="h-3.5 w-3.5 text-zinc-400" />
                回看三摊乱麻开场
              </button>
            </div>
          </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 角落常驻悬浮胶囊：一眼可见但绝不污染主工作区（由全局非对称弹簧物理引擎统一驱动按压与回弹） */}
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="tactile-btn inline-flex min-h-[40px] items-center gap-2 rounded-full border border-zinc-800 bg-zinc-950/95 px-3.5 py-2 text-xs font-medium text-white shadow-xl backdrop-blur hover:border-zinc-700"
      >
        <GraduationCap className="h-3.5 w-3.5 text-amber-400" />
        <span>评审控制台</span>
        <span className="text-zinc-600">|</span>
        <span className="inline-flex items-center gap-1 text-[11px] text-zinc-300">
          <span
            className={`h-1.5 w-1.5 rounded-full transition-colors ${
              hasApiKey ? 'bg-emerald-400' : xrayEnabled ? 'bg-sky-400' : 'bg-amber-400'
            }`}
          />
          {hasApiKey ? '满血AI已连' : '填Key / 架构透视'}
        </span>
      </button>
    </div>
  );
}
