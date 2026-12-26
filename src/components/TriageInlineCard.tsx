import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  Cpu,
  Flame,
  UserCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { EvidenceRef, TriageTier } from '../types/copilot';
import { SmoothExpand, SpringMorphContent } from '../ui/MotionPrimitives';
import { SPRING_ICON, SPRING_LAYOUT } from '../ui/motionTokens';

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
  justUnlocked?: boolean;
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
  justUnlocked = false,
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
  const headerBtnRef = useRef<HTMLButtonElement | null>(null);
  const bodyCollapseRef = useRef<HTMLDivElement | null>(null);
  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;

  useLayoutEffect(() => {
    const el = bodyCollapseRef.current;
    if (!el) return;
    if (!expanded && typeof document !== 'undefined' && el.contains(document.activeElement)) {
      (document.activeElement as HTMLElement | null)?.blur?.();
    }
    el.inert = !expanded;
  }, [expanded]);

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
    <motion.article
      layout="position"
      transition={SPRING_LAYOUT}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98 }}
      id={`triage-card-${id}`}
      className={`relative overflow-hidden rounded-2xl ${
        expanded
          ? 'surface-card-elevated'
          : status === 'done'
            ? 'surface-card bg-zinc-50/70 opacity-80 hover:opacity-100'
            : justUnlocked
              ? 'surface-card ring-2 ring-emerald-400/75'
              : 'surface-card hover:border-zinc-300/95 hover:shadow-[0_8px_24px_-8px_rgba(9,9,11,0.065)]'
      }`}
    >
      {/* 左侧激活丝滑指示条 */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute top-3 bottom-3 left-0 w-[3px] rounded-r-full bg-zinc-950 transition-all duration-200 ease-out ${
          expanded ? 'scale-y-100 opacity-100' : 'scale-y-50 opacity-0'
        }`}
      />

      {/* 极简呼吸感折叠行：定制微压阻尼 + 旋转箭头 + 状态点弹簧形变 */}
      <button
        ref={headerBtnRef}
        id={`triage-hdr-${id}`}
        type="button"
        aria-expanded={expanded}
        onClick={onToggleExpand}
        className="no-tactile group/hdr flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors duration-150 hover:bg-zinc-50/75 active:bg-zinc-100/65 sm:px-5"
      >
        <div className="flex min-w-0 flex-1 items-center gap-3 transition-transform duration-100 ease-out group-active/hdr:scale-[0.996]">
          <div className="relative flex h-5 w-5 shrink-0 items-center justify-center">
            <AnimatePresence mode="popLayout" initial={false}>
              {status === 'done' ? (
                <motion.span
                  key="done-check"
                  initial={{ scale: 0.4, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.4, opacity: 0 }}
                  transition={SPRING_ICON}
                  className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-white shadow-sm"
                >
                  <Check className="h-3 w-3 stroke-[2.5]" />
                </motion.span>
              ) : (
                <motion.span
                  key={`dot-${status}-${tier}`}
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.6, opacity: 0 }}
                  transition={{ duration: 0.16 }}
                  className={`h-2.5 w-2.5 rounded-full transition-colors ${
                    status === 'blocked_taboo'
                      ? 'bg-rose-500 ring-4 ring-rose-100'
                      : status === 'waiting_colleague'
                        ? 'bg-zinc-300'
                        : tier === 'fire_first'
                          ? 'bg-amber-500 ring-4 ring-amber-100/70'
                          : tier === 'quick_win'
                            ? 'bg-sky-500'
                            : 'bg-zinc-900'
                  }`}
                />
              )}
            </AnimatePresence>
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p
                className={`truncate text-[14px] font-semibold tracking-tight transition-colors ${
                  status === 'done' ? 'text-zinc-400 line-through' : 'text-zinc-950'
                }`}
              >
                {title}
              </p>
              {isCustomFreeform && (
                <span className="rounded-md bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                  {freeformEngine === 'deepseek_live' ? 'DeepSeek 实时新单' : '新丢入实测'}
                </span>
              )}
              {justUnlocked && status !== 'done' && (
                <motion.span
                  initial={{ opacity: 0, scale: 0.85 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={SPRING_ICON}
                  className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-900"
                >
                  ✓ 核价刚解锁
                </motion.span>
              )}
            </div>

            {status !== 'done' && (
              <p className="mt-0.5 truncate text-xs text-zinc-500">
                <span className="font-medium text-zinc-700">{projectTag}</span>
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
              className={`rounded-md px-1.5 py-0.5 text-[11px] font-medium transition-colors ${
                status === 'blocked_taboo'
                  ? 'bg-rose-100 text-rose-800'
                  : 'bg-zinc-100 text-zinc-600'
              }`}
            >
              {redlineCount} 红线
            </span>
          )}
          <span
            className={`flex h-6 w-6 items-center justify-center rounded-lg transition-colors duration-150 ${
              expanded
                ? 'bg-zinc-900/5 text-zinc-900'
                : 'text-zinc-400 group-hover/hdr:bg-zinc-100 group-hover/hdr:text-zinc-700'
            }`}
          >
            <ChevronDown
              className={`h-4 w-4 transition-transform duration-240 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                expanded ? 'rotate-180' : 'rotate-0'
              }`}
            />
          </span>
        </div>
      </button>

      {/* 120fps 零重排、零卸载跳变、可随时中途打断反向的常驻热备 Grid 手风琴展开体 */}
      <div
        ref={bodyCollapseRef}
        data-open={expanded ? 'true' : 'false'}
        className={`grid-collapse ${!expanded ? 'pointer-events-none select-none' : ''}`}
      >
        <div className="grid-collapse-inner">
          <LayoutGroup id={`card-inner-${id}`}>
            <div className="border-t border-zinc-100 px-4 pt-3.5 pb-4 sm:px-5">
              {/* 1. 前置阻塞快捷点火提示 */}
              <SmoothExpand
                show={
                  status === 'waiting_colleague' &&
                  Boolean(waitingColleagueHint) &&
                  Boolean(onQuickFireColleague)
                }
              >
                <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/75 px-3.5 py-2.5 text-xs text-amber-950">
                  <span>
                    <strong>⏸ 等内部核价回音：</strong>
                    {waitingColleagueHint}
                  </span>
                  <button
                    type="button"
                    onClick={onQuickFireColleague}
                    className="tactile-btn inline-flex items-center gap-1 rounded-lg bg-zinc-950 px-3 py-1.5 text-[11.5px] font-semibold text-white shadow-sm hover:bg-zinc-800"
                  >
                    <Flame className="h-3 w-3 text-amber-400" />
                    先一键向闫姐发核价（10秒拿回底价解锁）
                  </button>
                </div>
              </SmoothExpand>

              {/* 2. 人物关系与沟通分寸名片 */}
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
                          className={`tactile-btn inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-medium ${
                            speaking
                              ? 'border-zinc-900 bg-zinc-900 text-white shadow-sm'
                              : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50'
                          }`}
                        >
                          <SpringMorphContent stateKey={speaking ? 'stop' : 'play'}>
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
                          </SpringMorphContent>
                        </button>
                      )}

                      {onSelectEvidence && !isCustomFreeform && (
                        <button
                          type="button"
                          onClick={() => onSelectEvidence(keyEvidence)}
                          className="tactile-btn group/ev inline-flex items-center gap-0.5 rounded-lg border border-zinc-200 bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50 hover:text-zinc-950"
                        >
                          {keyEvidence.label}
                          <ArrowUpRight className="h-3 w-3 transition-transform duration-150 group-hover/ev:translate-x-0.5 group-hover/ev:-translate-y-0.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <p className="mt-1.5 leading-relaxed text-zinc-600">
                  {personaBrief.stanceAndTaboo}
                </p>
              </div>

              {/* 3. 面试官架构 X 光透视条（丝滑高度展开） */}
              <SmoothExpand show={xrayEnabled}>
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
                      <span className="font-semibold text-emerald-300">
                        [Human-in-the-Loop 边界]{' '}
                      </span>
                      <span>{xrayInfo.humanGate}</span>
                    </div>
                  </div>
                </div>
              </SmoothExpand>

              {/* 4. 实际成品画布 */}
              {children}
            </div>
          </LayoutGroup>
        </div>
      </div>
    </motion.article>
  );
}
