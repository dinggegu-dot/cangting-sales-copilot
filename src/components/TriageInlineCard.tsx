import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  Cpu,
  Flame,
  UserCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { EvidenceRef, TriageTier } from '../types/copilot';

export interface ArchitectureXrayInfo {
  triageFormula: string;
  aiLayer: string;
  codeGuardLayer: string;
  humanGate: string;
}

export interface RolePersonaBrief {
  who: string;
  roleTag: '真业主拍板人' | '中间渠道代理' | '科研实验方' | '内部协同同事' | '现场新客户';
  stanceAndTaboo: string;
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
  personaBrief: RolePersonaBrief;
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

const ROLE_TAG_STYLE: Record<RolePersonaBrief['roleTag'], string> = {
  真业主拍板人: 'bg-zinc-900 text-white',
  中间渠道代理: 'bg-amber-100/80 text-amber-950',
  科研实验方: 'bg-sky-100/80 text-sky-950',
  内部协同同事: 'bg-zinc-100 text-zinc-700',
  现场新客户: 'bg-emerald-100/80 text-emerald-950',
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
  personaBrief,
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

  return (
    <article
      id={`triage-card-${id}`}
      className={`overflow-hidden rounded-2xl border bg-white transition-all ${
        expanded
          ? 'border-zinc-900 shadow-[0_8px_30px_rgba(0,0,0,0.06)]'
          : status === 'done'
            ? 'border-zinc-200/60 bg-zinc-50/50 opacity-75 hover:opacity-100'
            : 'border-zinc-200/85 hover:border-zinc-300'
      }`}
    >
      {/* 极简呼吸感折叠行：去掉杂乱彩色胶囊堆砌，只保留[状态点 + 清晰动作标题 + 对象身份 & 时间窗] */}
      <button
        type="button"
        aria-expanded={expanded}
        onClick={onToggleExpand}
        className="flex min-h-[58px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-zinc-50/60 sm:px-5"
      >
        <div className="flex min-w-0 flex-1 items-center gap-3">
          {status === 'done' ? (
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
              <Check className="h-3 w-3" />
            </span>
          ) : (
            <span
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                status === 'blocked_taboo'
                  ? 'bg-rose-500 ring-4 ring-rose-100'
                  : status === 'waiting_colleague'
                    ? 'bg-zinc-300'
                    : tier === 'fire_first'
                      ? 'bg-amber-500'
                      : tier === 'quick_win'
                        ? 'bg-sky-500'
                        : 'bg-zinc-900'
              }`}
            />
          )}

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p
                className={`truncate text-[14px] font-semibold ${
                  status === 'done' ? 'text-zinc-400 line-through' : 'text-zinc-950'
                }`}
              >
                {title}
              </p>
              {isCustomFreeform && (
                <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                  {freeformEngine === 'deepseek_live' ? 'DeepSeek 实时新单' : '新丢入实测'}
                </span>
              )}
            </div>

            {status !== 'done' && (
              <p className="mt-0.5 truncate text-xs text-zinc-500">
                <span>{projectTag}</span>
                <span className="mx-1.5 text-zinc-300">·</span>
                <span>{whyRankedHere}</span>
              </p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2.5 text-xs">
          {status !== 'done' && (
            <span className="hidden text-zinc-500 sm:inline">{deadline}</span>
          )}
          {redlineCount > 0 && status !== 'done' && (
            <span
              className={`rounded-md px-1.5 py-0.5 text-[11px] font-medium ${
                status === 'blocked_taboo'
                  ? 'bg-rose-100 text-rose-800'
                  : 'bg-zinc-100 text-zinc-600'
              }`}
            >
              {redlineCount} 红线
            </span>
          )}
          {expanded ? (
            <ChevronUp className="h-4 w-4 text-zinc-500" />
          ) : (
            <ChevronDown className="h-4 w-4 text-zinc-400" />
          )}
        </div>
      </button>

      {/* 就地展开态：人物立场与分寸名片（2秒看懂谁是谁、为什么不能踩雷） + 成品画布 */}
      {expanded && (
        <div className="border-t border-zinc-100 px-4 pt-3.5 pb-4 sm:px-5">
          {/* 1. 前置阻塞快捷点火提示（当本卡正等商务闫姐回音时） */}
          {status === 'waiting_colleague' && waitingColleagueHint && onQuickFireColleague && (
            <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/75 px-3.5 py-2.5 text-xs text-amber-950">
              <span>
                <strong>⏸ 等内部核价回音：</strong>
                {waitingColleagueHint}
              </span>
              <button
                type="button"
                onClick={onQuickFireColleague}
                className="inline-flex items-center gap-1 rounded-lg bg-zinc-950 px-3 py-1.5 text-[11.5px] font-semibold text-white hover:bg-zinc-800"
              >
                <Flame className="h-3 w-3 text-amber-400" />
                先一键向闫姐发核价（10秒拿回底价解锁）
              </button>
            </div>
          )}

          {/* 2. 人物关系与沟通分寸名片（无需背熟 5000 字材料也能一秒看懂人情世故） */}
          <div className="mb-3.5 rounded-xl border border-zinc-200/80 bg-zinc-50/80 p-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <UserCheck className="h-3.5 w-3.5 text-zinc-600" />
                <span className="font-semibold text-zinc-950">{personaBrief.who}</span>
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold ${
                    ROLE_TAG_STYLE[personaBrief.roleTag]
                  }`}
                >
                  {personaBrief.roleTag}
                </span>
              </div>

              {keyEvidence && (
                <div className="flex items-center gap-1.5">
                  {canSpeak && (
                    <button
                      type="button"
                      onClick={() => handleSpeakQuote(keyEvidence.quote)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                        speaking
                          ? 'border-zinc-900 bg-zinc-900 text-white'
                          : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100'
                      }`}
                    >
                      {speaking ? (
                        <>
                          <VolumeX className="h-3 w-3" />
                          停止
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
                      className="inline-flex items-center gap-0.5 rounded-lg border border-zinc-200 bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950"
                    >
                      {keyEvidence.label}
                      <ArrowUpRight className="h-3 w-3" />
                    </button>
                  )}
                </div>
              )}
            </div>

            <p className="mt-1.5 leading-relaxed text-zinc-600">{personaBrief.stanceAndTaboo}</p>
          </div>

          {/* 3. 面试官架构 X 光透视条（仅在评审悬浮舱开启[架构透视]时呈现） */}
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

          {/* 4. 实际成品画布 */}
          {children}
        </div>
      )}
    </article>
  );
}
