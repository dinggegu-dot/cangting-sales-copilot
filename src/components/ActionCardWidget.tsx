import { useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Flame,
  Lock,
  PencilLine,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Undo2,
} from 'lucide-react';
import type {
  EvidenceRef,
  GuardrailRuleResult,
  LandmineChip,
} from '../types/copilot';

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

interface ActionCardWidgetProps {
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
  completed: boolean;
  onToggleComplete: (copyText?: string) => void;
  primaryActionLabel?: string;
  onSelectEvidence: (ev: EvidenceRef) => void;
  hasApiKey: boolean;
  isPolishing?: boolean;
  polishError?: string | null;
  onPolishWithAi?: (instruction: string) => Promise<void>;
  onOpenByokModal: () => void;
}

export function ActionCardWidget({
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
  completed,
  onToggleComplete,
  primaryActionLabel = '一键复制并标记办结',
  onSelectEvidence,
  hasApiKey,
  isPolishing = false,
  polishError,
  onPolishWithAi,
  onOpenByokModal,
}: ActionCardWidgetProps) {
  const [expandedEditor, setExpandedEditor] = useState(false);
  const [expandedCompletedPreview, setExpandedCompletedPreview] = useState(false);
  const [polishInstruction, setPolishInstruction] = useState('');

  const blockFailures = guardrails.filter((r) => !r.passed && r.severity === 'block');
  const warnFailures = guardrails.filter((r) => !r.passed && r.severity === 'warn');
  const isBlocked = blockFailures.length > 0;

  // 输入为空或正在敲入小数点过渡态（如 "4."）时保持平和的待输入提示，避免逐键输入时闪红抖动
  const isPriceInputPending = Boolean(
    priceSlot && (!priceSlot.value.trim() || /^\d+\.$/.test(priceSlot.value.trim())),
  );
  const nonPendingBlockFailures = blockFailures.filter(
    (r) => !(isPriceInputPending && r.ruleId.includes('price')),
  );
  const isWaitingPriceOnly = isBlocked && nonPendingBlockFailures.length === 0;

  if (completed && !isBlocked && !expandedCompletedPreview) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200/90 bg-emerald-50/55 px-4 py-3 transition-all">
        <div className="flex items-center gap-2.5">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
            <Check className="h-3.5 w-3.5" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-emerald-950">{recipientBadge}</span>
              <span className="text-xs text-emerald-900/80">· {title}</span>
            </div>
            <p className="text-[11px] text-emerald-700">已复制合规内容并标记办结</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setExpandedCompletedPreview(true)}
            className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100/80"
          >
            查看全文
          </button>
          <button
            type="button"
            onClick={() => onToggleComplete()}
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-50"
          >
            <Undo2 className="h-3 w-3" />
            撤回修改
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`rounded-2xl border bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.03)] transition-all ${
        nonPendingBlockFailures.length > 0
          ? 'border-rose-300 ring-1 ring-rose-200/60'
          : 'border-slate-200/90'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
              {recipientBadge}
            </span>
            <span className="text-[11px] font-medium text-amber-700">{deadline}</span>
          </div>
          <h4 className="mt-1 text-sm font-semibold text-slate-900">{title}</h4>
        </div>

        {isWaitingPriceOnly ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-800 ring-1 ring-inset ring-sky-200">
            待确认核定价
          </span>
        ) : nonPendingBlockFailures.length > 0 ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 ring-1 ring-inset ring-rose-200">
            <AlertOctagon className="h-3 w-3" />
            拦截 {nonPendingBlockFailures.length} 处禁忌
          </span>
        ) : warnFailures.length > 0 ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
            <AlertTriangle className="h-3 w-3" />
            含 {warnFailures.length} 项提醒
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200/80">
            <ShieldCheck className="h-3.5 w-3.5" />
            {guardrails.length > 0 ? `已排雷（${guardrails.length} 项通过）` : '要素已对齐'}
          </span>
        )}
      </div>

      {strategyOptions && strategyOptions.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-50 p-1.5 ring-1 ring-inset ring-slate-200/75">
          <span className="px-1.5 text-[11px] font-medium text-slate-500">口径选择：</span>
          {strategyOptions.map((opt) => (
            <button
              key={opt.label}
              type="button"
              onClick={opt.onClick}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all ${
                opt.active
                  ? opt.risky
                    ? 'bg-rose-600 text-white shadow-sm'
                    : 'bg-white text-sky-800 shadow-sm ring-1 ring-slate-200'
                  : 'text-slate-600 hover:bg-white/60 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}

      {priceSlot && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-sky-200/80 bg-sky-50/45 px-3 py-2.5">
          <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs shadow-sm focus-within:border-sky-500 focus-within:ring-1 focus-within:ring-sky-500">
            <span className="text-slate-500">{priceSlot.label}</span>
            <input
              type="text"
              inputMode="decimal"
              value={priceSlot.value}
              onChange={(e) => priceSlot.onChange(e.target.value)}
              placeholder={priceSlot.placeholder}
              aria-label={priceSlot.label}
              className="w-14 font-mono text-xs font-semibold text-slate-900 outline-none placeholder:font-normal placeholder:text-slate-400"
            />
            <span className="font-medium text-slate-700">万元</span>
          </label>
          <button
            type="button"
            onClick={() => priceSlot.onChange(priceSlot.quickFillValue)}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-sky-300 bg-white px-2.5 py-1 text-xs font-medium text-sky-800 shadow-sm transition-colors hover:bg-sky-100 active:scale-[0.99]"
          >
            <Sparkles className="h-3.5 w-3.5 text-sky-600" />
            {priceSlot.quickFillLabel}
          </button>
          {priceSlot.value && (
            <button
              type="button"
              onClick={() => priceSlot.onChange('')}
              className="text-[11px] text-slate-500 underline hover:text-slate-800"
            >
              清空
            </button>
          )}
        </div>
      )}

      {/* 异常或提示出现时自动展开，即使待填核定价也不遮蔽黄色完整性提示 */}
      {(nonPendingBlockFailures.length > 0 || warnFailures.length > 0) && (
        <div className="mt-3 space-y-2">
          {[...nonPendingBlockFailures, ...warnFailures].map((fail) => {
            const isBlock = fail.severity === 'block';
            return (
              <div
                key={fail.ruleId}
                className={`rounded-xl border p-3 text-xs ${
                  isBlock
                    ? 'border-rose-200 bg-rose-50/85 text-rose-950'
                    : 'border-amber-200 bg-amber-50/80 text-amber-950'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-semibold">
                    {isBlock ? (
                      <AlertOctagon className="h-4 w-4 shrink-0 text-rose-600" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                    )}
                    {fail.title}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectEvidence(fail.evidence)}
                    className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-700 hover:border-sky-300 hover:text-sky-700"
                  >
                    原话：{fail.evidence.label}
                    <ArrowUpRight className="h-3 w-3" />
                  </button>
                </div>
                {fail.matchedTerms.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {fail.matchedTerms.map((t) => (
                      <span
                        key={t}
                        className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold ${
                          isBlock ? 'bg-rose-200/70 text-rose-950' : 'bg-amber-200/70 text-amber-950'
                        }`}
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                )}
                <p className="mt-1 text-[11.5px] leading-relaxed opacity-90">{fail.rationale}</p>
              </div>
            );
          })}
        </div>
      )}

      <div className="mt-3">
        {!expandedEditor ? (
          <div className="rounded-xl border border-slate-200/75 bg-slate-50/75 px-3.5 py-3">
            <p className="line-clamp-5 whitespace-pre-wrap text-[13.5px] leading-relaxed text-slate-800">
              {draft}
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {landmines && landmines.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-amber-50/70 px-3 py-2 ring-1 ring-inset ring-amber-200/80">
                <span className="flex items-center gap-1 text-[11px] font-semibold text-amber-900">
                  <Flame className="h-3.5 w-3.5 text-amber-600" />
                  试一下防踩雷护栏：
                </span>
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
                      className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${
                        active
                          ? 'border-rose-500 bg-rose-600 text-white'
                          : 'border-amber-300 bg-white text-amber-950 hover:border-rose-400 hover:bg-rose-50'
                      }`}
                    >
                      {active ? `✓ 已注入（再点移除）` : lm.label}
                    </button>
                  );
                })}
              </div>
            )}

            <textarea
              id={`editor-${id}`}
              rows={8}
              value={draft}
              onChange={(e) => onChangeDraft(e.target.value)}
              className={`w-full rounded-xl border p-3 text-[13.5px] leading-relaxed text-slate-900 outline-none transition-colors ${
                nonPendingBlockFailures.length > 0
                  ? 'border-rose-300 bg-rose-50/20 focus:border-rose-500'
                  : 'border-slate-300 bg-white focus:border-sky-500'
              }`}
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              {onPolishWithAi ? (
                <div className="flex min-w-[200px] flex-1 flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={polishInstruction}
                    onChange={(e) => setPolishInstruction(e.target.value)}
                    placeholder="让小汐按新指令微调语气（如：再简短口语化一点）…"
                    className="min-w-[170px] flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs outline-none focus:border-sky-400 focus:bg-white"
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
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                    >
                      <Sparkles className="h-3 w-3" />
                      {isPolishing ? '微调中…' : 'AI 微调'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onOpenByokModal}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                    >
                      配 Key 实时微调
                    </button>
                  )}
                </div>
              ) : (
                <span />
              )}

              <button
                type="button"
                onClick={onResetDraft}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              >
                <RotateCcw className="h-3 w-3" />
                恢复默认草稿
              </button>
            </div>
            {polishError && <p className="text-[11px] text-rose-600">{polishError}</p>}
          </div>
        )}
      </div>

      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 pt-1">
        <button
          type="button"
          onClick={() => setExpandedEditor((v) => !v)}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
        >
          <PencilLine className="h-3.5 w-3.5" />
          {expandedEditor ? '收起编辑框' : landmines?.length ? '展开全文 / 改字或试踩雷' : '展开全文 / 修改话术'}
          {expandedEditor ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>

        <div className="flex items-center gap-2">
          {completed && expandedCompletedPreview && (
            <button
              type="button"
              onClick={() => setExpandedCompletedPreview(false)}
              className="rounded-xl px-3 py-2 text-xs font-medium text-slate-500 hover:bg-slate-100"
            >
              收起回执
            </button>
          )}
          <button
            type="button"
            disabled={isBlocked}
            onClick={() => {
              setExpandedCompletedPreview(false);
              onToggleComplete(draft);
            }}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold shadow-sm transition-all active:scale-[0.985] ${
              isBlocked
                ? 'cursor-not-allowed bg-slate-100 text-slate-400 ring-1 ring-inset ring-slate-200'
                : completed
                  ? 'border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                  : 'bg-sky-600 text-white hover:bg-sky-700'
            }`}
          >
            {isBlocked ? (
              <>
                <Lock className="h-3.5 w-3.5" />
                {isWaitingPriceOnly ? '填入核定价后解锁' : '消除红线后可发'}
              </>
            ) : completed ? (
              <>
                <Undo2 className="h-3.5 w-3.5" />
                撤回办结状态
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
    </div>
  );
}
