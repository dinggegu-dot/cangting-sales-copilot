import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  FileSpreadsheet,
  FileText,
  MessageSquare,
  Mic,
  Upload,
  Zap,
} from 'lucide-react';
import type { ProjectCaseId, SourceType } from '../types/copilot';
import { EASE_STAGE, SPRING_ICON, SPRING_LAYOUT } from '../ui/motionTokens';

interface ChaosToOrderStageProps {
  onCompleteTransform: () => void;
  onSkipInstant: () => void;
  onOpenMultimodalDrop: () => void;
  onInspectRawCase: (caseId: ProjectCaseId, source: SourceType) => void;
}

const RAW_CHAOS_CARDS: Array<{
  caseId: ProjectCaseId;
  emoji: string;
  code: string;
  title: string;
  timeNote: string;
  oldIllusion: string;
  rawTruth: string;
  chips: Array<{ label: string; source: SourceType; icon: 'mic' | 'memo' | 'wx' | 'xlsx' }>;
}> = [
  {
    caseId: 'sceneC',
    emoji: '🌊',
    code: 'CT-26114',
    title: '砚湖水库大坝检查与清杂',
    timeNote: '刚刚 16:39 跑完现场',
    oldIllusion: '旧项目卡：预估 16 万打包查坝+清杂，走代理维修框架',
    rawTruth:
      '录音与微信冲突：邱主任当场说“16万我都没听过！检查归检查”；口误漏问真水深，周四短会免跑，明天下午前要发调档清单（禁发公司介绍）。',
    chips: [
      { label: '4人混音转写', source: 'transcript', icon: 'mic' },
      { label: '7行手机便签', source: 'memo', icon: 'memo' },
      { label: '邱主任/贺旭微信', source: 'wechat', icon: 'wx' },
    ],
  },
  {
    caseId: 'sceneB',
    emoji: '🌉',
    code: 'CT-26110',
    title: '北洄河跨河桥梁水下巡查',
    timeNote: '贺旭 17:33 刚跨单催 PDF',
    oldIllusion: '旧项目卡：6.8 万跑望桐+南渡两座桥，周二机器直接进场',
    rawTruth:
      '录音与表格冲突：南渡桥未列计划只跑望桐（单桥差旅待问闫姐）；叫停盲目进场改交白牌样例，许工半截 7 列表打印被裁掉最右一列急等重发。',
    chips: [
      { label: '桥底风噪录音', source: 'transcript', icon: 'mic' },
      { label: '半截7列.xlsx', source: 'wechat', icon: 'xlsx' },
      { label: '双轨报价隔离微信', source: 'wechat', icon: 'wx' },
    ],
  },
  {
    caseId: 'sceneA',
    emoji: '🔬',
    code: 'CT-26107',
    title: '湾屿理工海洋实验室科研平台',
    timeNote: '工程魏巍 15:29 提问待回',
    oldIllusion: '旧项目卡：48 万买 2 台 S2，周五带样机去学校水池',
    rawTruth:
      '录音与微信冲突：48 万含买外部相机与隔振台，开整单会触发高校单一来源审计；博士生急等无烧字原片与 25fps 时间戳跑 Python，阿巍还在等实验说明。',
    chips: [
      { label: '实验室3人录音', source: 'transcript', icon: 'mic' },
      { label: '错字便签(“发群李”)', source: 'memo', icon: 'memo' },
      { label: '唐沐/魏巍待回微信', source: 'wechat', icon: 'wx' },
    ],
  },
];

const TRANSFORM_STEPS = [
  '还原 3 场拜访 11 位说话人身份，修正同音错字并挤出 16万 / 6.8万 / 48万 旧卡泡沫',
  '自动挡掉 2 场白跑外勤，提炼各角色致命禁忌红线并修复《望桐桥 P07》A4 横版 7 列防裁切表',
  '锁定 18:00 同事下班窗口：将 3 条内部商务/工程点火追问置顶，生成全景最优出牌队列',
];

export function ChaosToOrderStage({
  onCompleteTransform,
  onSkipInstant,
  onOpenMultimodalDrop,
  onInspectRawCase,
}: ChaosToOrderStageProps) {
  const [stepIdx, setStepIdx] = useState<number>(-1);

  useEffect(() => {
    if (stepIdx < 0) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      onCompleteTransform();
      return;
    }

    if (stepIdx < TRANSFORM_STEPS.length) {
      const timer = window.setTimeout(() => {
        setStepIdx((s) => s + 1);
      }, 340);
      return () => window.clearTimeout(timer);
    }

    const doneTimer = window.setTimeout(() => {
      onCompleteTransform();
    }, 220);
    return () => window.clearTimeout(doneTimer);
  }, [stepIdx, onCompleteTransform]);

  const isTransforming = stepIdx >= 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={EASE_STAGE}
      className="flex min-h-[calc(100dvh-3.5rem)] flex-col justify-center px-4 pt-8 pb-24 sm:px-8"
    >
      <div className="mx-auto w-full max-w-4xl space-y-7">
        {/* 情境抬头：一秒代入林可 12/22 17:48 车内处境 */}
        <div className="space-y-2.5">
          <div className="inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-white px-3 py-1 text-xs font-medium text-zinc-600 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            <span>12 月 22 日 周二 17:48 · 销售林可刚走出砚湖水库坐回车里</span>
          </div>

          <h2 className="text-2xl font-semibold tracking-tight text-zinc-950 sm:text-[28px] sm:leading-snug">
            手头攒了 3 场拜访、12 份互相打架的原始碎片，离同事 18:00 下班只剩 12 分钟。
          </h2>

          <p className="max-w-3xl text-sm leading-relaxed text-zinc-600">
            旧项目卡上的预算全是泡沫，微信里代理商正跨单催打印缺列的表格，工程同事还在等回复才能查固件，而每位真业主都有碰不得的禁忌。以林可的身份把这堆乱麻交给<strong>小汐</strong>——亲眼看它如何理出今晚最顺手的出牌顺序。
          </p>
        </div>

        {/* 三摊原始现场乱麻卡片（Before 态势：级联浮现 + 纯 GPU 微悬停浮起质感） */}
        <div className="grid gap-3.5 md:grid-cols-3">
          {RAW_CHAOS_CARDS.map((card, idx) => (
            <motion.div
              key={card.caseId}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, delay: idx * 0.05, ease: [0.16, 1, 0.3, 1] }}
              className="flex"
            >
              <div className="surface-card flex w-full flex-col justify-between rounded-2xl p-4 transition-[transform,border-color,box-shadow] duration-200 ease-out hover:-translate-y-1 hover:border-zinc-300/95 hover:shadow-[0_12px_28px_-10px_rgba(9,9,11,0.08)]">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-900">
                    <span>{card.emoji}</span>
                    <span>{card.title}</span>
                  </span>
                  <span className="font-mono text-[10.5px] text-zinc-400">{card.code}</span>
                </div>

                <p className="text-[11px] font-medium text-amber-700">{card.timeNote}</p>

                <div className="rounded-xl bg-zinc-50 p-2.5 text-xs leading-relaxed">
                  <p className="text-[11px] text-zinc-400 line-through">{card.oldIllusion}</p>
                  <p className="mt-1.5 text-[12px] text-zinc-800">{card.rawTruth}</p>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5 border-t border-zinc-100 pt-2.5">
                {card.chips.map((ch) => (
                  <button
                    key={ch.label}
                    type="button"
                    onClick={() => onInspectRawCase(card.caseId, ch.source)}
                    className="tactile-btn group/chip inline-flex items-center gap-1 rounded-lg border border-zinc-200/85 bg-zinc-50/75 px-2 py-1 text-[10.5px] font-medium text-zinc-600 hover:border-zinc-300 hover:bg-white hover:text-zinc-950 hover:shadow-[0_2px_6px_rgba(0,0,0,0.04)]"
                  >
                    {ch.icon === 'mic' && <Mic className="h-2.5 w-2.5 text-zinc-400" />}
                    {ch.icon === 'memo' && <FileText className="h-2.5 w-2.5 text-zinc-400" />}
                    {ch.icon === 'wx' && <MessageSquare className="h-2.5 w-2.5 text-zinc-400" />}
                    {ch.icon === 'xlsx' && (
                      <FileSpreadsheet className="h-2.5 w-2.5 text-emerald-600" />
                    )}
                    <span>{ch.label}</span>
                    <ArrowUpRight className="h-2.5 w-2.5 text-zinc-400 transition-transform duration-150 group-hover/chip:translate-x-0.5 group-hover/chip:-translate-y-0.5 group-hover/chip:text-zinc-800" />
                  </button>
                ))}
              </div>
              </div>
            </motion.div>
          ))}
        </div>

        {/* 1.1 秒蜕变进度动画 或 一键启动主操作栏（丝滑切换） */}
        <AnimatePresence mode="wait" initial={false}>
          {isTransforming ? (
            <motion.div
              key="transforming-bar"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={SPRING_LAYOUT}
              role="status"
              aria-live="polite"
              className="space-y-3 rounded-2xl border border-zinc-900 bg-zinc-950 p-5 text-xs text-zinc-200 shadow-xl"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <span className="h-2 w-2 animate-ping rounded-full bg-emerald-400" />
                  <span>小汐正在交叉核对 12 份原材并编排分诊顺序…</span>
                </div>
                <span className="font-mono text-[11px] text-emerald-400">
                  {Math.min(100, Math.round(((stepIdx + 1) / (TRANSFORM_STEPS.length + 1)) * 100))}%
                </span>
              </div>

              {/* 连续流体进度条 */}
              <div className="h-1 w-full overflow-hidden rounded-full bg-zinc-800">
                <motion.div
                  initial={{ scaleX: 0.08 }}
                  animate={{
                    scaleX: Math.min(1, (stepIdx + 1) / TRANSFORM_STEPS.length),
                  }}
                  transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
                  style={{ transformOrigin: 'left' }}
                  className="h-full w-full rounded-full bg-emerald-400"
                />
              </div>

              <div className="space-y-2 pt-0.5">
                {TRANSFORM_STEPS.map((label, idx) => {
                  const done = stepIdx > idx;
                  const active = stepIdx === idx;
                  return (
                    <div
                      key={label}
                      className={`flex items-center gap-2 transition-opacity duration-200 ${
                        done || active ? 'opacity-100' : 'opacity-35'
                      }`}
                    >
                      {done ? (
                        <motion.span
                          initial={{ scale: 0.4, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          transition={SPRING_ICON}
                          className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-zinc-950"
                        >
                          <Check className="h-2.5 w-2.5 stroke-[3]" />
                        </motion.span>
                      ) : (
                        <span className="flex h-4 w-4 shrink-0 items-center justify-center">
                          <span
                            className={`h-2 w-2 rounded-full ${
                              active ? 'bg-amber-400' : 'bg-zinc-600'
                            }`}
                          />
                        </span>
                      )}
                      <span className={done ? 'text-emerald-300' : 'text-zinc-200'}>{label}</span>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="action-bar"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={EASE_STAGE}
              className="surface-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4"
            >
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setStepIdx(0)}
                  className="tactile-btn group/cta inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-zinc-950 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-zinc-800 hover:shadow-md"
                >
                  <Zap className="h-4 w-4 fill-amber-400 text-amber-400" />
                  交给小汐：把 12 份碎片理成最优出牌序
                  <ArrowRight className="h-4 w-4 transition-transform duration-200 ease-out group-hover/cta:translate-x-1" />
                </button>

                <button
                  type="button"
                  onClick={onOpenMultimodalDrop}
                  className="tactile-btn inline-flex min-h-[46px] items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50/80 px-4 py-2.5 text-xs font-semibold text-zinc-800 hover:border-zinc-300 hover:bg-white hover:shadow-sm"
                >
                  <Upload className="h-3.5 w-3.5 text-zinc-600" />
                  直接语音口述 / 拖入 .docx 或 .xlsx 自由实测
                </button>
              </div>

              <button
                type="button"
                onClick={onSkipInstant}
                className="tactile-btn rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-500 underline decoration-zinc-300 underline-offset-4 hover:bg-zinc-100 hover:text-zinc-900"
              >
                跳过动画，直达分诊台
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
