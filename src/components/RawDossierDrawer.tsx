import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  FileSpreadsheet,
  FileText,
  MessageSquare,
  Mic,
  Sparkles,
  Square,
  StickyNote,
  Volume2,
} from 'lucide-react';
import { CASE_BUNDLES, CASE_ORDER } from '../data/scheduleData';
import type {
  EvidenceRef,
  ProjectCaseId,
  SourceType,
  TranscriptSegment,
} from '../types/copilot';
import { SlidingTabButton, SpringMorphContent } from '../ui/MotionPrimitives';
import { SPRING_PILL, smoothScrollToElement } from '../ui/motionTokens';

interface RawDossierCanvasProps {
  activeCaseId: ProjectCaseId;
  onSelectCaseId: (id: ProjectCaseId) => void;
  activeSource: SourceType;
  onSelectSource: (source: SourceType) => void;
  highlightedTargetId: string | null;
  jumpSeq?: number;
  onHighlightTarget: (targetId: string) => void;
  activeEvidence: EvidenceRef | null;
  showResolvedAsr: boolean;
  onToggleResolvedAsr: () => void;
}

const SOURCE_TABS: Array<{
  key: SourceType;
  label: string;
  icon: typeof FileText;
}> = [
  { key: 'transcript', label: '录音时间轴', icon: Mic },
  { key: 'wechat', label: '微信/表格', icon: MessageSquare },
  { key: 'memo', label: '便签', icon: StickyNote },
  { key: 'card', label: '旧项目卡', icon: FileText },
];

const KEY_AUDIO_PINS: Record<
  ProjectCaseId,
  Array<{ targetId: string; time: string; label: string }>
> = {
  sceneC: [
    { targetId: 'tr-0051', time: '00:51', label: '被子大拦污栅' },
    { targetId: 'tr-0112', time: '01:12', label: '16万/16米问混漏水深' },
    { targetId: 'tr-0143', time: '01:43', label: '未听过16万' },
    { targetId: 'tr-0242', time: '02:42', label: '禁发公司介绍' },
    { targetId: 'tr-0302', time: '03:02', label: '爪爪好小' },
    { targetId: 'tr-0425', time: '04:25', label: '禁写保证清干净' },
  ],
  sceneB: [
    { targetId: 'b-tr1-0046', time: '片1 00:46', label: '南渡桥未列计划' },
    { targetId: 'b-tr1-0234', time: '片1 02:34', label: '禁写病害等级' },
    { targetId: 'b-tr1-0312', time: '片1 03:12', label: '险漏6.8万底价' },
    { targetId: 'b-tr2-0038', time: '片2 00:38', label: '先看样例不进场' },
    { targetId: 'b-tr2-0158', time: '片2 01:58', label: '购机报价隔离' },
  ],
  sceneA: [
    { targetId: 'a-tr-0122', time: '01:22', label: '禁画面烧字要时间戳' },
    { targetId: 'a-tr-0139', time: '01:39', label: '惯导+水听器同步' },
    { targetId: 'a-tr-0233', time: '02:33', label: '要采集端时钟' },
    { targetId: 'a-tr-0423', time: '04:23', label: '周五水池有课别空跑' },
    { targetId: 'a-tr-0502', time: '05:02', label: '禁开48万单一来源' },
    { targetId: 'a-tr-0645', time: '06:45', label: '群发禁加密' },
  ],
};

const TONE_BAR_COLORS = {
  amber: 'bg-amber-400',
  sky: 'bg-sky-500',
  emerald: 'bg-emerald-500',
  violet: 'bg-violet-500',
};

const TONE_DOT_COLORS = {
  amber: 'bg-amber-500',
  sky: 'bg-sky-500',
  emerald: 'bg-emerald-500',
  violet: 'bg-violet-500',
};

export function RawDossierDrawer({
  activeCaseId,
  onSelectCaseId,
  activeSource,
  onSelectSource,
  highlightedTargetId,
  jumpSeq = 0,
  onHighlightTarget,
  activeEvidence,
  showResolvedAsr,
  onToggleResolvedAsr,
}: RawDossierCanvasProps) {
  const bundle = CASE_BUNDLES[activeCaseId];
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [speakingSegId, setSpeakingSegId] = useState<string | null>(null);
  const [localPinSeq, setLocalPinSeq] = useState(0);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    if (!highlightedTargetId) return;
    const timer = window.setTimeout(() => {
      const el = containerRef.current?.querySelector<HTMLElement>(
        `#source-anchor-${highlightedTargetId}`,
      );
      smoothScrollToElement(el, { mode: 'center', durationMs: 250 });
    }, 35);
    return () => window.clearTimeout(timer);
  }, [activeCaseId, activeSource, highlightedTargetId, jumpSeq, localPinSeq]);

  const handleToggleSpeak = (seg: TranscriptSegment) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (speakingSegId === seg.id) {
      window.speechSynthesis.cancel();
      setSpeakingSegId(null);
      return;
    }

    window.speechSynthesis.cancel();
    const cleanedSpeech = seg.rawText.replace(/\[[^\]]+\]/g, '');
    const utter = new SpeechSynthesisUtterance(`${seg.resolvedSpeaker}说：${cleanedSpeech}`);
    utter.lang = 'zh-CN';
    // 按角色区分语速与音调，营造现场多角色对话临场感
    if (seg.speakerTone === 'amber') {
      utter.pitch = 0.88;
      utter.rate = 0.98;
    } else if (seg.speakerTone === 'sky') {
      utter.pitch = 1.15;
      utter.rate = 1.05;
    } else if (seg.speakerTone === 'violet') {
      utter.pitch = 1.02;
      utter.rate = 1.12;
    } else {
      utter.pitch = 0.94;
      utter.rate = 0.96;
    }
    utter.onend = () => setSpeakingSegId(null);
    utter.onerror = () => setSpeakingSegId(null);
    setSpeakingSegId(seg.id);
    window.speechSynthesis.speak(utter);
  };

  const pins = KEY_AUDIO_PINS[activeCaseId];

  return (
    <div ref={containerRef} className="space-y-3.5">
      {/* 顶部案件切换与 4 源切换 */}
      <div className="space-y-2 border-b border-zinc-100 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex gap-1 rounded-xl bg-zinc-100 p-1">
            {CASE_ORDER.map((cid) => {
              const b = CASE_BUNDLES[cid];
              const selected = cid === activeCaseId;
              return (
                <SlidingTabButton
                  key={cid}
                  active={selected}
                  onClick={() => {
                    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
                    setSpeakingSegId(null);
                    onSelectCaseId(cid);
                  }}
                  layoutGroupId="dossier-case-pill"
                  variant="dark"
                  className="!py-1"
                >
                  {b.shortTitle}
                </SlidingTabButton>
              );
            })}
          </div>
          {activeEvidence && (
            <span className="text-[11px] font-medium text-zinc-500">
              当前定位：{activeEvidence.label}
            </span>
          )}
        </div>

        <div role="tablist" className="grid grid-cols-4 gap-1 rounded-xl bg-zinc-100/90 p-1">
          {SOURCE_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeSource === tab.key;
            return (
              <SlidingTabButton
                key={tab.key}
                role="tab"
                ariaSelected={active}
                active={active}
                onClick={() => onSelectSource(tab.key)}
                layoutGroupId="dossier-source-pill"
                variant="white"
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </SlidingTabButton>
            );
          })}
        </div>
      </div>

      <motion.div
        key={`${activeCaseId}-${activeSource}`}
        initial={{ opacity: 0.35, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
      >
        {/* 录音时间轴 + 冲突打点 + 语音试听 */}
        {activeSource === 'transcript' && (
          <div className="space-y-3">
            <div className="rounded-2xl border border-zinc-200/90 bg-zinc-50/70 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-zinc-500">
                  {bundle.transcriptHeader}
                </span>
                <button
                  type="button"
                  onClick={onToggleResolvedAsr}
                  aria-pressed={showResolvedAsr}
                  className={`tactile-btn inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium ${
                    showResolvedAsr
                      ? 'bg-zinc-900 text-white shadow-sm'
                      : 'border border-zinc-300 bg-white text-zinc-700 hover:border-zinc-400'
                  }`}
                >
                  <SpringMorphContent stateKey={showResolvedAsr ? 'resolved' : 'raw'}>
                    <Sparkles className="h-3 w-3" />
                    {showResolvedAsr ? '说话人还原：开' : '原始转写'}
                  </SpringMorphContent>
                </button>
              </div>

              {/* 可视化说话人声纹色块进度条（仿 Apple 语音备忘录悬停弹性放大） */}
              <div
                aria-label="录音说话人时间轴"
                className="mt-2.5 flex h-3 w-full items-center gap-[2px] overflow-hidden rounded-full bg-zinc-200/90 p-0.5"
              >
                {bundle.transcriptSegments.map((seg) => {
                  const isSelected = highlightedTargetId === seg.id;
                  return (
                    <button
                      key={seg.id}
                      type="button"
                      title={`${seg.timestamp} ${seg.resolvedSpeaker}`}
                      onClick={() => {
                        setLocalPinSeq((s) => s + 1);
                        onHighlightTarget(seg.id);
                      }}
                      className={`no-tactile h-full flex-1 origin-center rounded-sm transition-all duration-150 ${
                        TONE_BAR_COLORS[seg.speakerTone]
                      } ${
                        isSelected
                          ? 'scale-y-110 opacity-100 ring-2 ring-zinc-900'
                          : 'opacity-65 hover:scale-y-125 hover:opacity-100 active:scale-y-95'
                      }`}
                    />
                  );
                })}
              </div>

              {/* 关键冲突打点胶囊：共享滑块底色丝滑跟随 + 一键跳到录音核心交锋时刻 */}
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <span className="text-[10.5px] font-medium text-zinc-400">关键打点：</span>
                {pins.map((pin) => {
                  const active = highlightedTargetId === pin.targetId;
                  return (
                    <button
                      key={pin.targetId}
                      type="button"
                      onClick={() => {
                        setLocalPinSeq((s) => s + 1);
                        onHighlightTarget(pin.targetId);
                      }}
                      className={`no-tactile group/pin relative rounded-full px-2.5 py-0.5 text-[10.5px] font-medium transition-colors ${
                        active
                          ? 'text-white'
                          : 'border border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400 hover:bg-zinc-50'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId={`audio-pin-pill-${activeCaseId}`}
                          layoutDependency={highlightedTargetId}
                          transition={SPRING_PILL}
                          className="absolute inset-0 rounded-full bg-zinc-900 shadow-sm"
                        />
                      )}
                      <span className="relative z-10 inline-flex items-center gap-1 transition-transform duration-100 group-active/pin:scale-[0.95]">
                        <span className="font-mono opacity-75">{pin.time}</span>
                        <span>{pin.label}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 逐段录音与原声合成试听按钮 */}
            <div className="divide-y divide-zinc-100 rounded-2xl border border-zinc-200/85 bg-white">
              {bundle.transcriptSegments.map((seg) => {
                const isHighlighted = highlightedTargetId === seg.id;
                const isSpeaking = speakingSegId === seg.id;
                return (
                  <div
                    key={seg.id}
                    id={`source-anchor-${seg.id}`}
                    className={`p-3 transition-colors duration-200 ${
                      isHighlighted ? 'evidence-highlight' : 'hover:bg-zinc-50/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[11px] text-zinc-400">{seg.timestamp}</span>
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${TONE_DOT_COLORS[seg.speakerTone]}`}
                        />
                        <span className="text-xs font-semibold text-zinc-900">
                          {showResolvedAsr ? seg.resolvedSpeaker : seg.rawSpeaker}
                        </span>
                        {showResolvedAsr && (
                          <span className="text-[11px] text-zinc-400">{seg.resolvedRole}</span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleToggleSpeak(seg)}
                        className={`tactile-btn inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium ${
                          isSpeaking
                            ? 'bg-zinc-900 text-white shadow-sm'
                            : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900'
                        }`}
                      >
                        <SpringMorphContent stateKey={isSpeaking ? 'stop' : 'play'}>
                          {isSpeaking ? (
                            <>
                              <Square className="h-2.5 w-2.5 fill-current" />
                              停止
                            </>
                          ) : (
                            <>
                              <Volume2 className="h-3 w-3" />
                              试听
                            </>
                          )}
                        </SpringMorphContent>
                      </button>
                    </div>

                    <p className="mt-1 text-[13px] leading-relaxed text-zinc-800">{seg.rawText}</p>

                    {showResolvedAsr &&
                      seg.corrections?.map((c) => (
                        <span
                          key={c.raw}
                          className="mt-1.5 inline-block rounded bg-zinc-100 px-2 py-0.5 text-[11px] text-zinc-700"
                        >
                          术语还原：「{c.raw}」→ <strong>{c.corrected}</strong>
                        </span>
                      ))}

                    {showResolvedAsr && seg.resolvedNote && (
                      <p className="mt-1.5 border-l-2 border-zinc-300 pl-2 text-xs text-zinc-500">
                        {seg.resolvedNote}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 微信与 Excel 附件 */}
        {activeSource === 'wechat' && (
          <div className="space-y-3">
            {bundle.excelAttachment && (
              <div className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900">
                  <FileSpreadsheet className="h-4 w-4 text-zinc-600" />
                  {bundle.excelAttachment.fileName}
                </div>
                <p className="mt-0.5 text-[11px] text-zinc-500">
                  {bundle.excelAttachment.caption}
                </p>
                <div className="scroll-x-pane mt-2 overflow-x-auto rounded-xl border border-zinc-200 bg-white">
                  <table className="w-full min-w-[440px] border-collapse text-left text-[11px]">
                    <thead className="bg-zinc-50 text-zinc-700">
                      <tr>
                        {bundle.excelAttachment.headers.map((h, idx) => (
                          <th key={idx} className="border border-zinc-200 px-2 py-1 font-semibold">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {bundle.excelAttachment.rows.map((r, rIdx) => (
                        <tr key={rIdx}>
                          {r.map((cell, cIdx) => (
                            <td
                              key={cIdx}
                              className="border border-zinc-200 px-2 py-1 text-zinc-700"
                            >
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {bundle.wechatThreads.map((th) => (
              <div key={th.id} className="rounded-2xl border border-zinc-200/85 bg-white p-3">
                <div className="mb-2 border-b border-zinc-100 pb-1.5">
                  <p className="text-xs font-semibold text-zinc-900">{th.contactName}</p>
                  <p className="text-[11px] text-zinc-400">
                    {th.contactRole} · {th.dateLabel}
                  </p>
                </div>
                <div className="divide-y divide-zinc-100">
                  {th.messages.map((m) => {
                    const isHighlighted = highlightedTargetId === m.id;
                    return (
                      <div
                        key={m.id}
                        id={`source-anchor-${m.id}`}
                        className={`py-2.5 transition-colors duration-200 ${
                          isHighlighted ? 'evidence-highlight rounded-xl px-2' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-zinc-800">{m.sender}</span>
                          <span className="font-mono text-[11px] text-zinc-400">{m.time}</span>
                        </div>
                        <p className="mt-1 text-[13px] leading-relaxed text-zinc-700">{m.text}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 手机便签 */}
        {activeSource === 'memo' && (
          <div className="divide-y divide-zinc-100 rounded-2xl border border-zinc-200/85 bg-white">
            {bundle.memos.map((memo) => {
              const isHighlighted = highlightedTargetId === memo.id;
              return (
                <div
                  key={memo.id}
                  id={`source-anchor-${memo.id}`}
                  className={`p-3 transition-colors duration-200 ${
                    isHighlighted ? 'evidence-highlight' : 'hover:bg-zinc-50/60'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs text-zinc-400">#{memo.lineNo}</span>
                    <span className="text-[11px] font-medium text-zinc-500">
                      {memo.statusLabel}
                    </span>
                  </div>
                  <p className="mt-1 text-[13.5px] font-medium text-zinc-900">{memo.text}</p>
                  <p className="mt-1 text-xs text-zinc-500">{memo.aiNote}</p>
                </div>
              );
            })}
          </div>
        )}

        {/* 原项目卡 */}
        {activeSource === 'card' && (
          <div className="divide-y divide-zinc-100 rounded-2xl border border-zinc-200/85 bg-white">
            {bundle.originalCardFields.map((f) => {
              const isHighlighted = highlightedTargetId === f.id;
              return (
                <div
                  key={f.id}
                  id={`source-anchor-${f.id}`}
                  className={`p-3 transition-colors duration-200 ${
                    isHighlighted ? 'evidence-highlight' : 'hover:bg-zinc-50/60'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-zinc-400">{f.label}</span>
                    {f.isDisputed && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600">
                        <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                        现场已推翻
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[13.5px] text-zinc-900">{f.value}</p>
                  {f.disputeHint && (
                    <p className="mt-1 text-xs text-zinc-500">核实：{f.disputeHint}</p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </motion.div>
    </div>
  );
}
