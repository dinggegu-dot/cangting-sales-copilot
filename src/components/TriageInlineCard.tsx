import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  Cpu,
  Flame,
  PauseCircle,
  Shield,
  Sparkles,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import type { EvidenceRef, TriageTier } from '../types/copilot';

export interface ArchitectureXrayInfo {
  triageFormula: string;
  aiLayer: string;
  codeGuardLayer: string;
  humanGate: string;
}

interface TriageInlineCardProps {
  id: string;
  tier: TriageTier;
  isCustomFreeform?: boolean;
  freeformEngine?: 'deepseek_live' | 'local_compiler';
  projectTag: string;
  title: string;
  deadline: string;
  whyRankedHere: string;
  redlineCount: number;
  status: 'done' | 'blocked_taboo' | 'waiting_colleague' | 'ready';
  expanded: boolean;
  onToggleExpand: () => void;
  keyEvidence?: EvidenceRef;
  onSelectEvidence?: (ev: EvidenceRef) => void;
  waitingColleagueHint?: string;
  onQuickFireColleague?: () => void;
  xrayEnabled: boolean;
  xrayInfo: ArchitectureXrayInfo;
  children: React.ReactNode;
}

const TIER_META: Record<
  TriageTier,
  {
    badge: string;
    badgeStyle: string;
    icon: 'fire' | 'zap' | 'shield' | 'pause';
  }
> = {
  fire_first: {
    badge: '第1顺位 · 先点火解锁',
    badgeStyle: 'bg-amber-100/90 text-amber-950 border-amber-200',
    icon: 'fire',
  },
  quick_win: {
    badge: '第2顺位 · 催办秒清',
    badgeStyle: 'bg-sky-100/85 text-sky-950 border-sky-200',
    icon: 'zap',
  },
  redline_core: {
    badge: '第3顺位 · 甲方高红线',
    badgeStyle: 'bg-zinc-900 text-white border-zinc-900',
    icon: 'shield',
  },
  waiting_unlock: {
    badge: '等同事回执自动唤醒',
    badgeStyle: 'bg-zinc-100 text-zinc-600 border-zinc-200',
    icon: 'pause',
  },
};

export function TriageInlineCard({
  id,
  tier,
  isCustomFreeform = false,
  freeformEngine,
  projectTag,
  title,
  deadline,
  whyRankedHere,
  redlineCount,
  status,
  expanded,
  onToggleExpand,
  keyEvidence,
  onSelectEvidence,
  waitingColleagueHint,
  onQuickFireColleague,
  xrayEnabled,
  xrayInfo,
  children,
}: TriageInlineCardProps) {
  const [speaking, setSpeaking] = useState(false);
  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    if (!expanded && speaking && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
    }
  }, [expanded, speaking]);

  useEffect(() => {
    return () => {
      if (speaking && typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [speaking]);

  const handleSpeakQuote = (quote: string) => {
    if (!canSpeak) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(quote);
    utter.lang = 'zh-CN';
    utter.rate = 1.04;
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utter);
  };

  const tierMeta = TIER_META[tier];

  return (
    <article
      id={`triage-card-${id}`}
      className={`overflow-hidden rounded-2xl border bg-white transition-all ${
        expanded
          ? 'border-zinc-900/90 shadow-[0_8px_28px_rgba(0,0,0,0.06)]'
          : status === 'done'
            ? 'border-zinc-200/70 bg-zinc-50/60 opacity-85 hover:opacity-100'
            : 'border-zinc-200/90 shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:border-zinc-300'
      }`}
    >
      {/* 全景折叠态头部：一眼看清顺位、标题、为什么排这、红线盾牌数 */}
      <button
        type="button"
        aria-expanded={expanded}
        onClick={onToggleExpand}
        className="flex min-h-[64px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-zinc-50/75 sm:px-5"
      >
        <div className="flex min-w-0 flex-1 items-start gap-3">
          {/* 左侧完成态 / 状态指示圆点 */}
          <div className="mt-1 shrink-0">
            {status === 'done' ? (
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-white">
                <Check className="h-3 w-3" />
              </span>
            ) : (
              <span
                className={`block h-2.5 w-2.5 rounded-full ${
                  status === 'blocked_taboo'
                    ? 'bg-rose-500 ring-4 ring-rose-100'
                    : status === 'waiting_colleague'
                      ? 'bg-zinc-400'
                      : tier === 'fire_first'
                        ? 'bg-amber-500 ring-4 ring-amber-100'
                        : 'bg-emerald-500'
                }`}
              />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {status !== 'done' && (
                <span
                  className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10.5px] font-semibold ${tierMeta.badgeStyle}`}
                >
                  {tierMeta.icon === 'fire' && <Flame className="h-2.5 w-2.5" />}
                  {tierMeta.icon === 'zap' && <Zap className="h-2.5 w-2.5" />}
                  {tierMeta.icon === 'shield' && <Shield className="h-2.5 w-2.5" />}
                  {tierMeta.icon === 'pause' && <PauseCircle className="h-2.5 w-2.5" />}
                  {tierMeta.badge}
                </span>
              )}

              {isCustomFreeform && (
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-1.5 py-0.5 text-[10.5px] font-semibold text-white">
                  <Sparkles className="h-2.5 w-2.5" />
                  {freeformEngine === 'deepseek_live' ? 'DeepSeek 实时新单' : '新丢入动态编译'}
                </span>
              )}

              <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-zinc-600">
                {projectTag}
              </span>

              <span className="text-[11px] font-medium text-zinc-500">{deadline}</span>

              {redlineCount > 0 && status !== 'done' && (
                <span
                  className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10.5px] font-medium ${
                    status === 'blocked_taboo'
                      ? 'bg-rose-100 text-rose-800'
                      : 'bg-zinc-100 text-zinc-700'
                  }`}
                >
                  🛡️ {redlineCount}条红线守护
                </span>
              )}
            </div>

            <p
              className={`mt-1 text-[14px] font-semibold leading-snug ${
                status === 'done' ? 'text-zinc-400 line-through' : 'text-zinc-950'
              }`}
            >
              {title}
            </p>

            {status !== 'done' && (
              <p className="mt-0.5 truncate text-xs text-zinc-500">{whyRankedHere}</p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 text-xs font-medium">
          <span
            className={`hidden sm:inline ${
              status === 'done'
                ? 'text-emerald-700'
                : status === 'blocked_taboo'
                  ? 'text-rose-600'
                  : status === 'waiting_colleague'
                    ? 'text-zinc-500'
                    : 'text-zinc-900'
            }`}
          >
            {status === 'done'
              ? '已办妥'
              : expanded
                ? '收起'
                : status === 'waiting_colleague'
                  ? '等核价解锁'
                  : '展开处理'}
          </span>
          {expanded ? (
            <ChevronUp className="h-4 w-4 text-zinc-500" />
          ) : (
            <ChevronDown className="h-4 w-4 text-zinc-400" />
          )}
        </div>
      </button>

      {/* 就地展开态：上下文原声胶囊 + 架构透视条 + 成品工作区 */}
      {expanded && (
        <div className="border-t border-zinc-100 px-4 pt-3.5 pb-4 sm:px-5">
          {/* 1. 前置阻塞快捷点火提示（当本卡正等商务闫姐回音时） */}
          {status === 'waiting_colleague' && waitingColleagueHint && onQuickFireColleague && (
            <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-950">
              <span>
                <strong>⏸ 前置卡点待解锁：</strong>
                {waitingColleagueHint}
              </span>
              <button
                type="button"
                onClick={onQuickFireColleague}
                className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-3 py-1.5 text-[11.5px] font-semibold text-white hover:bg-zinc-800"
              >
                <Flame className="h-3 w-3 text-amber-400" />
                先一键发出闫姐核价（10秒拿回核定价解锁）
              </button>
            </div>
          )}

          {/* 2. 原话证据锚点 + 5 秒现场原声朗读胶囊 */}
          {keyEvidence && (
            <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-zinc-50 px-3 py-2 text-xs text-zinc-600">
              <div className="min-w-0 flex-1">
                <span className="font-semibold text-zinc-800">关键依据：</span>
                <span className="italic text-zinc-600">“{keyEvidence.quote}”</span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {canSpeak && (
                  <button
                    type="button"
                    onClick={() => handleSpeakQuote(keyEvidence.quote)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${
                      speaking
                        ? 'border-zinc-900 bg-zinc-900 text-white'
                        : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100'
                    }`}
                  >
                    {speaking ? (
                      <>
                        <VolumeX className="h-3 w-3" />
                        停止试听
                      </>
                    ) : (
                      <>
                        <Volume2 className="h-3 w-3" />
                        听原话
                      </>
                    )}
                  </button>
                )}

                {onSelectEvidence && !isCustomFreeform && (
                  <button
                    type="button"
                    onClick={() => onSelectEvidence(keyEvidence)}
                    className="inline-flex items-center gap-0.5 rounded-lg border border-zinc-200 bg-white px-2 py-1 font-mono text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950"
                  >
                    {keyEvidence.label}
                    <ArrowUpRight className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* 3. 面试官架构 X 光透视条（仅在顶栏开启[架构透视]时呈现，平时对销售零干扰） */}
          {xrayEnabled && (
            <div className="mb-3.5 space-y-1.5 rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-[11px] leading-relaxed text-zinc-200">
              <div className="flex items-center gap-1.5 font-semibold text-emerald-400">
                <Cpu className="h-3.5 w-3.5" />
                <span>架构 X 光透视（Code × LLM Workflow × 受控 Agent × 人工闸门分工）</span>
              </div>
              <div className="grid gap-1.5 sm:grid-cols-2">
                <div>
                  <span className="font-semibold text-amber-300">[分诊排序算法] </span>
                  <span>{xrayInfo.triageFormula}</span>
                </div>
                <div>
                  <span className="font-semibold text-sky-300">[AI 语义/Agent 层] </span>
                  <span>{xrayInfo.aiLayer}</span>
                </div>
                <div>
                  <span className="font-semibold text-rose-300">[100% 确定性 Code 护栏] </span>
                  <span>{xrayInfo.codeGuardLayer}</span>
                </div>
                <div>
                  <span className="font-semibold text-emerald-300">[Human-in-the-Loop 边界] </span>
                  <span>{xrayInfo.humanGate}</span>
                </div>
              </div>
            </div>
          )}

          {/* 4. 实际成品画布（话术编辑器 / 横版 PDF 表格 / CSV 与纯净流对比） */}
          {children}
        </div>
      )}
    </article>
  );
}
