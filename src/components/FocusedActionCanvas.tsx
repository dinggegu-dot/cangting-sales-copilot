import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Copy,
  Flame,
  Lock,
  RotateCcw,
  Sparkles,
  Undo2,
} from 'lucide-react';
import type {
  EvidenceRef,
  GuardrailRuleResult,
  LandmineChip,
} from '../types/copilot';
import { SlidingTabButton, SmoothExpand } from '../ui/MotionPrimitives';
import { EASE_ACCORDION } from '../ui/motionTokens';
import { LabCsvArtifactBox } from './LabCsvArtifactBox';

interface StrategyOption {
  label: string;
  active: boolean;
  risky?: boolean;
  onClick: () => void;
}

interface PriceSlotControl {
  label: string;
  value: string;
  placeholder: string;
  quickFillLabel: string;
  quickFillValue: string;
  onChange: (val: string) => void;
}

interface FocusedActionCanvasProps {
  id: string;
  recipientBadge: string;
  title: string;
  deadline: string;
  draft: string;
  onChangeDraft: (val: string) => void;
  onResetDraft: () => void;
  guardrails: GuardrailRuleResult[];
  landmines?: LandmineChip[];
  strategyOptions?: StrategyOption[];
  priceSlot?: PriceSlotControl;
  showLabCsvArtifact?: boolean;
  primaryActionLabel?: string;
  completed: boolean;
  onToggleComplete: (copyText?: string) => void;
  onNextPendingAction?: () => void;
  onSelectEvidence: (ev: EvidenceRef) => void;
  onToast: (msg: string) => void;
  hasApiKey: boolean;
  isPolishing?: boolean;
  polishError?: string | null;
  onPolishWithAi?: (instruction: string) => Promise<void>;
  onOpenByokModal: () => void;
}

export function FocusedActionCanvas({
  id,
  recipientBadge,
  title,
  deadline,
  draft,
  onChangeDraft,
  onResetDraft,
  guardrails,
  landmines,
  strategyOptions,
  priceSlot,
  showLabCsvArtifact = false,
  primaryActionLabel = '复制文本并标记办结',
  completed,
  onToggleComplete,
  onNextPendingAction,
  onSelectEvidence,
  onToast,
  hasApiKey,
  isPolishing = false,
  polishError,
  onPolishWithAi,
  onOpenByokModal,
}: FocusedActionCanvasProps) {
  const [showGuardrailLab, setShowGuardrailLab] = useState(false);
  const [polishInstruction, setPolishInstruction] = useState('');

  const blockFailures = guardrails.filter((r) => !r.passed && r.severity === 'block');
  const warnFailures = guardrails.filter((r) => !r.passed && r.severity === 'warn');
  const isBlocked = blockFailures.length > 0;

  const isPriceInputPending = Boolean(
    priceSlot && (!priceSlot.value.trim() || /^\d+\.$/.test(priceSlot.value.trim())),
  );
  const nonPendingBlockFailures = blockFailures.filter(
    (r) => !(isPriceInputPending && r.ruleId.includes('price')),
  );
  const isWaitingPriceOnly = isBlocked && nonPendingBlockFailures.length === 0;

  const statusText =
    nonPendingBlockFailures.length > 0
      ? `拦截 ${nonPendingBlockFailures.length} 处禁忌`
      : isWaitingPriceOnly
        ? '待确认核定价'
        : completed
          ? '已办结'
          : `已排雷（${guardrails.length} 项通过）`;

  return (
    <div className="space-y-4">
      {/* 专注画布头部 + 状态护盾微形变 */}
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-zinc-100 pb-3">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-zinc-500">
            <span>{recipientBadge}</span>
            <span>·</span>
            <span>{deadline}</span>
          </div>
          <h3 className="mt-0.5 text-base font-semibold tracking-tight text-zinc-900">{title}</h3>
        </div>

        <span
          className={`relative inline-flex items-center gap-1.5 overflow-hidden rounded-full px-2.5 py-1 text-xs font-medium transition-colors duration-200 ${
            nonPendingBlockFailures.length > 0
              ? 'bg-rose-100/80 text-rose-900'
              : isWaitingPriceOnly
                ? 'bg-amber-100/75 text-amber-900'
                : 'bg-zinc-100 text-zinc-800'
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full transition-colors ${
              nonPendingBlockFailures.length > 0
                ? 'bg-rose-500'
                : isWaitingPriceOnly
                  ? 'bg-amber-500'
                  : 'bg-emerald-500'
            }`}
          />
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={statusText}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15 }}
            >
              {statusText}
            </motion.span>
          </AnimatePresence>
        </span>
      </div>

      {/* 口径切换（带物理共享滑块 Sliding Pill） */}
      {strategyOptions && strategyOptions.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 rounded-xl bg-zinc-100/90 p-1">
          {strategyOptions.map((opt) => (
            <SlidingTabButton
              key={opt.label}
              active={opt.active}
              onClick={opt.onClick}
              layoutGroupId={`strategy-pill-${id}`}
              variant={opt.risky ? 'danger' : 'white'}
              className="flex-1"
            >
              {opt.label}
            </SlidingTabButton>
          ))}
        </div>
      )}

      {/* 商务核价必填槽（丝滑显隐，!mt-0 + 内部 pt-3 消除 space-y 外部跳变） */}
      <SmoothExpand show={Boolean(priceSlot)} className="!mt-0">
        {priceSlot && (
          <div className="pt-3">
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-200/90 bg-zinc-50/85 px-3 py-2.5">
            <label className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs transition-colors focus-within:border-zinc-900">
              <span className="text-zinc-500">{priceSlot.label}</span>
              <input
                type="text"
                inputMode="decimal"
                value={priceSlot.value}
                onChange={(e) => priceSlot.onChange(e.target.value)}
                placeholder={priceSlot.placeholder}
                aria-label={priceSlot.label}
                className="w-14 font-mono text-xs font-semibold text-zinc-900 outline-none placeholder:font-normal placeholder:text-zinc-400"
              />
              <span className="font-medium text-zinc-700">万元</span>
            </label>

            <button
              type="button"
              onClick={() => priceSlot.onChange(priceSlot.quickFillValue)}
              className="tactile-btn inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-zinc-950 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800"
            >
              <Sparkles className="h-3 w-3 text-amber-300" />
              {priceSlot.quickFillLabel}
            </button>

            {priceSlot.value && (
              <button
                type="button"
                onClick={() => priceSlot.onChange('')}
                className="text-[11px] text-zinc-500 underline hover:text-zinc-900"
              >
                清空
              </button>
            )}
            </div>
          </div>
        )}
      </SmoothExpand>

      {/* 踩雷或缺失要素拦截提示（每条独立丝滑撑开与收拢，!mt-0 + pt-2.5 零瞬跳） */}
      <AnimatePresence initial={false}>
        {[...nonPendingBlockFailures, ...warnFailures].map((fail) => {
          const isBlock = fail.severity === 'block';
          return (
            <motion.div
              key={fail.ruleId}
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={EASE_ACCORDION}
              className="!mt-0 overflow-hidden"
            >
              <div className="pt-2.5">
                <div
                  className={`rounded-xl border p-3 text-xs ${
                    isBlock
                      ? 'border-rose-200 bg-rose-50/80 text-rose-950'
                      : 'border-amber-200 bg-amber-50/75 text-amber-950'
                  }`}
                >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-semibold">
                    {isBlock ? (
                      <AlertOctagon className="h-3.5 w-3.5 shrink-0 text-rose-600" />
                    ) : (
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                    )}
                    {fail.title}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectEvidence(fail.evidence)}
                    className="inline-flex items-center gap-0.5 text-[11px] font-medium underline"
                  >
                    原话：{fail.evidence.label}
                    <ArrowUpRight className="h-3 w-3" />
                  </button>
                </div>
                <p className="mt-1 text-[11.5px] leading-relaxed opacity-90">{fail.rationale}</p>
                </div>
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>

      {/* 唐沐专属：真实可下载的 25fps 时间戳 CSV 样数据与 Python 验证脚本 */}
      {showLabCsvArtifact && <LabCsvArtifactBox onToast={onToast} />}

      {/* 干净如信纸的可编辑正文画布 */}
      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <label htmlFor={`canvas-editor-${id}`} className="text-xs font-medium text-zinc-500">
            待发正文（可直接改字，实时守护客户禁忌）
          </label>
          <div className="flex items-center gap-2.5">
            {landmines && landmines.length > 0 && (
              <button
                type="button"
                onClick={() => setShowGuardrailLab((v) => !v)}
                className="tactile-btn inline-flex items-center gap-1 text-[11px] font-medium text-zinc-600 hover:text-zinc-950"
              >
                <Flame className="h-3 w-3 text-amber-500" />
                {showGuardrailLab ? '收起踩雷测试' : '试一下踩雷拦截'}
              </button>
            )}
            <button
              type="button"
              onClick={onResetDraft}
              className="tactile-btn inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-zinc-800"
            >
              <RotateCcw className="h-3 w-3" />
              重置默认
            </button>
          </div>
        </div>

        <SmoothExpand show={showGuardrailLab && Boolean(landmines && landmines.length > 0)}>
          {landmines && (
            <div className="mb-2.5 flex flex-wrap gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 p-2.5">
              {landmines.map((lm) => {
                const trimmed = lm.injectedText.trim();
                const active = draft.includes(trimmed);
                return (
                  <button
                    key={lm.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      if (active) {
                        onChangeDraft(
                          draft.replace(lm.injectedText, '').replace(trimmed, '').trimEnd(),
                        );
                      } else {
                        onChangeDraft(`${draft.trimEnd()}${lm.injectedText}`);
                      }
                    }}
                    className={`tactile-btn rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                      active
                        ? 'border-rose-600 bg-rose-600 text-white shadow-sm'
                        : 'border-zinc-300 bg-white text-zinc-700 hover:border-zinc-400'
                    }`}
                  >
                    {active ? '✓ 已注入违规句（再点移除）' : lm.label}
                  </button>
                );
              })}
            </div>
          )}
        </SmoothExpand>

        <textarea
          key={id}
          id={`canvas-editor-${id}`}
          rows={10}
          value={draft}
          onChange={(e) => onChangeDraft(e.target.value)}
          className={`w-full rounded-2xl border p-3.5 text-[13.5px] leading-relaxed text-zinc-900 outline-none transition-all duration-150 ${
            nonPendingBlockFailures.length > 0
              ? 'border-rose-300 bg-rose-50/20 shadow-[0_0_0_3px_rgba(244,63,94,0.08)] focus:border-rose-500'
              : 'border-zinc-200/90 bg-white shadow-[inset_0_1px_2px_rgba(0,0,0,0.02)] focus:border-zinc-900 focus:shadow-[0_0_0_3px_rgba(24,24,27,0.06)]'
          }`}
        />
      </div>

      {/* 可选：实时 AI 语气润色 */}
      {onPolishWithAi && (
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={polishInstruction}
            onChange={(e) => setPolishInstruction(e.target.value)}
            placeholder="让小汐微调语气（如：再简练口语化些）…"
            className="min-w-[180px] flex-1 rounded-xl border border-zinc-200 bg-zinc-50/70 px-3 py-2 text-xs outline-none transition-colors focus:border-zinc-900 focus:bg-white"
          />
          {hasApiKey ? (
            <button
              type="button"
              disabled={isPolishing || !polishInstruction.trim()}
              onClick={() => {
                if (polishInstruction.trim()) {
                  void onPolishWithAi(polishInstruction.trim());
                }
              }}
              className="tactile-btn inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-zinc-950 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-45"
            >
              <Sparkles className="h-3 w-3" />
              {isPolishing ? '微调中…' : 'AI 微调'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenByokModal}
              className="tactile-btn min-h-[34px] rounded-xl border border-zinc-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-zinc-600 hover:bg-zinc-50"
            >
              配 Key 实时微调
            </button>
          )}
        </div>
      )}
      {polishError && <p className="text-[11px] text-rose-600">{polishError}</p>}

      {/* 底部主操作栏 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3">
        {onNextPendingAction ? (
          <button
            type="button"
            onClick={onNextPendingAction}
            className="tactile-btn inline-flex items-center gap-1 text-xs font-medium text-zinc-500 hover:text-zinc-900"
          >
            切到下一项待办
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        ) : (
          <span />
        )}

        <button
          type="button"
          disabled={isBlocked}
          onClick={() => onToggleComplete(draft)}
          className={`tactile-btn inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold ${
            isBlocked
              ? 'cursor-not-allowed bg-zinc-100 text-zinc-400'
              : completed
                ? 'border border-zinc-300 bg-zinc-100 text-zinc-800 hover:bg-zinc-200'
                : 'bg-zinc-950 text-white shadow-sm hover:bg-zinc-800'
          }`}
        >
          {isBlocked ? (
            <>
              <Lock className="h-3.5 w-3.5" />
              {isWaitingPriceOnly ? '填入核定价后解锁' : '消除禁忌后可发'}
            </>
          ) : completed ? (
            <>
              <Undo2 className="h-3.5 w-3.5" />
              已办结（点此撤回）
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              {primaryActionLabel}
            </>
          )}
        </button>
      </div>
    </div>
  );
}
