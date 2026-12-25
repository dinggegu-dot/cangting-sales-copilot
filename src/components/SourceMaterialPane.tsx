import { useEffect, useRef } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  MessageSquare,
  Mic,
  Sparkles,
  StickyNote,
} from 'lucide-react';
import {
  ORIGINAL_PROJECT_CARD,
  SALES_MEMOS,
  TRANSCRIPT_META,
  TRANSCRIPT_SEGMENTS,
  WECHAT_THREADS,
} from '../data/sceneC';
import type { EvidenceRef, SourceType } from '../types/copilot';

interface SourceMaterialPaneProps {
  activeSource: SourceType;
  onSelectSource: (source: SourceType) => void;
  highlightedTargetId: string | null;
  activeEvidence: EvidenceRef | null;
  showResolvedAsr: boolean;
  onToggleResolvedAsr: () => void;
}

const SOURCE_TABS: Array<{
  key: SourceType;
  label: string;
  sublabel: string;
  icon: typeof FileText;
}> = [
  { key: 'card', label: '原项目卡', sublabel: '12/15 旧记录', icon: FileText },
  { key: 'transcript', label: '录音转写', sublabel: '27 段 · 06:35', icon: Mic },
  { key: 'memo', label: '手机随记', sublabel: '16:39 · 7 条', icon: StickyNote },
  { key: 'wechat', label: '会后微信', sublabel: '2 会话 · 8 条', icon: MessageSquare },
];

const SPEAKER_BADGE_STYLES = {
  amber: 'bg-amber-50 text-amber-800 border-amber-200',
  sky: 'bg-sky-50 text-sky-800 border-sky-200',
  emerald: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  violet: 'bg-violet-50 text-violet-800 border-violet-200',
};

export function SourceMaterialPane({
  activeSource,
  onSelectSource,
  highlightedTargetId,
  activeEvidence,
  showResolvedAsr,
  onToggleResolvedAsr,
}: SourceMaterialPaneProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!highlightedTargetId) return;
    const el = document.getElementById(`source-anchor-${highlightedTargetId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeSource, highlightedTargetId]);

  return (
    <section
      aria-label="手头四份原始材料"
      className="flex flex-col rounded-2xl border border-slate-200/90 bg-white shadow-sm lg:sticky lg:top-20 lg:h-[calc(100vh-6.25rem)]"
    >
      {/* 顶部标题与当前溯源状态 */}
      <div className="border-b border-slate-100 px-4 pt-3.5 pb-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">手头原始材料（4 份）</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              点击右侧任意「证据锚点」，此处自动切页并高亮原文出处
            </p>
          </div>
          {activeEvidence && (
            <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-medium text-sky-700 ring-1 ring-inset ring-sky-200">
              已定位：{activeEvidence.label}
            </span>
          )}
        </div>

        {/* 四个材料切换 Tab */}
        <div role="tablist" aria-label="原始材料分类" className="mt-3 grid grid-cols-4 gap-1.5">
          {SOURCE_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeSource === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onSelectSource(tab.key)}
                className={`flex flex-col items-start rounded-xl border px-2.5 py-2 text-left transition-all ${
                  isActive
                    ? 'border-sky-300 bg-sky-50/80 text-sky-950 shadow-sm'
                    : 'border-slate-200/70 bg-slate-50/60 text-slate-600 hover:border-slate-300 hover:bg-slate-100/70'
                }`}
              >
                <span className="flex items-center gap-1.5 text-xs font-semibold">
                  <Icon className={`h-3.5 w-3.5 ${isActive ? 'text-sky-600' : 'text-slate-400'}`} />
                  {tab.label}
                </span>
                <span className="mt-0.5 text-[11px] text-slate-500">{tab.sublabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 材料正文滚动区 */}
      <div ref={scrollContainerRef} className="flex-1 overflow-y-auto px-4 py-3.5">
        {activeSource === 'card' && (
          <div className="space-y-2.5">
            <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 px-3 py-2 text-xs text-amber-900">
              <span className="font-semibold">拜访前旧记录（12 月 15 日保存）：</span>
              包含 3 处与 12 月 22 日现场业主真实表态直接冲突的乐观假设。
            </div>
            {ORIGINAL_PROJECT_CARD.map((field) => {
              const isHighlighted = highlightedTargetId === field.id;
              return (
                <div
                  key={field.id}
                  id={`source-anchor-${field.id}`}
                  className={`rounded-xl border p-3 transition-all ${
                    isHighlighted
                      ? 'evidence-highlight border-sky-400'
                      : field.isDisputed
                        ? 'border-rose-200/80 bg-rose-50/30'
                        : 'border-slate-200/80 bg-slate-50/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-500">{field.label}</span>
                    {field.isDisputed && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100/80 px-2 py-0.5 text-[11px] font-medium text-rose-700">
                        <AlertTriangle className="h-3 w-3" />
                        现场已推翻
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm leading-relaxed text-slate-900">{field.value}</p>
                  {field.disputeHint && (
                    <p className="mt-1.5 rounded-lg bg-white/80 px-2.5 py-1.5 text-xs text-rose-700 ring-1 ring-inset ring-rose-200/60">
                      AI 交叉核验：{field.disputeHint}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {activeSource === 'transcript' && (
          <div className="space-y-3">
            {/* 录音元信息与 AI 说话人还原开关 */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-mono text-[11px] text-slate-600">{TRANSCRIPT_META.header}</p>
                  <p className="mt-0.5 text-xs font-medium text-amber-700">{TRANSCRIPT_META.environmentNote}</p>
                </div>
                <button
                  type="button"
                  onClick={onToggleResolvedAsr}
                  aria-pressed={showResolvedAsr}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    showResolvedAsr
                      ? 'border-sky-300 bg-sky-600 text-white shadow-sm hover:bg-sky-700'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {showResolvedAsr ? 'AI 说话人还原 & 纠错：已开启' : '切换查看 AI 说话人还原'}
                </button>
              </div>

              {showResolvedAsr && (
                <div className="mt-2.5 grid grid-cols-2 gap-1.5 border-t border-slate-200/80 pt-2.5">
                  {TRANSCRIPT_META.speakerMap.map((sp) => (
                    <div
                      key={sp.raw}
                      className={`rounded-lg border px-2 py-1 text-[11px] ${SPEAKER_BADGE_STYLES[sp.tone]}`}
                    >
                      <span className="font-mono opacity-75">{sp.raw} → </span>
                      <span className="font-semibold">{sp.name}</span>
                      <span className="block truncate text-[10px] opacity-85">{sp.role}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 27 段完整录音流水 */}
            <div className="space-y-2">
              {TRANSCRIPT_SEGMENTS.map((seg) => {
                const isHighlighted = highlightedTargetId === seg.id;
                return (
                  <div
                    key={seg.id}
                    id={`source-anchor-${seg.id}`}
                    className={`rounded-xl border p-2.5 transition-all ${
                      isHighlighted
                        ? 'evidence-highlight border-sky-400'
                        : 'border-slate-200/75 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[11px] font-medium text-slate-400">{seg.timestamp}</span>
                      {showResolvedAsr ? (
                        <>
                          <span
                            className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-semibold ${
                              SPEAKER_BADGE_STYLES[seg.speakerTone]
                            }`}
                          >
                            {seg.resolvedSpeaker}
                          </span>
                          <span className="text-[11px] text-slate-500">{seg.resolvedRole}</span>
                          <span className="ml-auto font-mono text-[10px] text-slate-400">原:{seg.rawSpeaker}</span>
                        </>
                      ) : (
                        <span className="inline-flex items-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-700">
                          {seg.rawSpeaker}
                        </span>
                      )}
                    </div>

                    <p className="mt-1.5 text-[13px] leading-relaxed text-slate-800">{seg.rawText}</p>

                    {showResolvedAsr && seg.corrections && seg.corrections.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {seg.corrections.map((c) => (
                          <span
                            key={c.raw}
                            className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-[11px] text-amber-900 ring-1 ring-inset ring-amber-200"
                          >
                            术语纠错：「{c.raw}」→ <strong>「{c.corrected}」</strong>（{c.reason}）
                          </span>
                        ))}
                      </div>
                    )}

                    {showResolvedAsr && seg.resolvedNote && (
                      <p className="mt-1.5 border-l-2 border-sky-400 pl-2 text-xs text-sky-900/90">
                        {seg.resolvedNote}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeSource === 'memo' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
              <span className="font-medium text-slate-800">12 月 22 日 16:39 · 林可手机便签</span>
              <span>拜访刚出门随手记（7 行）</span>
            </div>
            {SALES_MEMOS.map((memo) => {
              const isHighlighted = highlightedTargetId === memo.id;
              const badgeClass =
                memo.status === 'risk_gap'
                  ? 'bg-rose-50 text-rose-700 ring-rose-200'
                  : memo.status === 'answered_later'
                    ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                    : 'bg-sky-50 text-sky-700 ring-sky-200';
              return (
                <div
                  key={memo.id}
                  id={`source-anchor-${memo.id}`}
                  className={`rounded-xl border p-3 transition-all ${
                    isHighlighted ? 'evidence-highlight border-sky-400' : 'border-slate-200/80 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs text-slate-400">#{memo.lineNo}</span>
                    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${badgeClass}`}>
                      {memo.status === 'answered_later' && <CheckCircle2 className="h-3 w-3" />}
                      {memo.statusLabel}
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-medium text-slate-900">{memo.text}</p>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{memo.aiNote}</p>
                </div>
              );
            })}
          </div>
        )}

        {activeSource === 'wechat' && (
          <div className="space-y-4">
            {WECHAT_THREADS.map((thread) => (
              <div key={thread.id} className="rounded-xl border border-slate-200/90 bg-slate-50/50 p-3">
                <div className="mb-2.5 flex items-center justify-between border-b border-slate-200/80 pb-2">
                  <div>
                    <h3 className="text-xs font-semibold text-slate-900">{thread.contactName}</h3>
                    <p className="text-[11px] text-slate-500">{thread.contactRole}</p>
                  </div>
                  <span className="text-[11px] text-slate-400">{thread.dateLabel}</span>
                </div>
                <div className="space-y-2">
                  {thread.messages.map((msg) => {
                    const isHighlighted = highlightedTargetId === msg.id;
                    return (
                      <div
                        key={msg.id}
                        id={`source-anchor-${msg.id}`}
                        className={`rounded-xl border p-2.5 transition-all ${
                          isHighlighted
                            ? 'evidence-highlight border-sky-400'
                            : msg.isSelf
                              ? 'border-sky-200/70 bg-sky-50/50'
                              : 'border-slate-200/80 bg-white'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="text-xs font-semibold text-slate-800">
                            {msg.sender}
                            {msg.isSelf && <span className="ml-1 text-[11px] font-normal text-sky-700">(我)</span>}
                          </span>
                          <span className="font-mono text-[11px] text-slate-400">{msg.time}</span>
                        </div>
                        <p className="mt-1 text-[13px] leading-relaxed text-slate-800">{msg.text}</p>
                        {msg.tag && (
                          <span
                            className={`mt-1.5 inline-block rounded-md px-2 py-0.5 text-[11px] font-medium ${
                              msg.tag.tone === 'warning'
                                ? 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200'
                                : msg.tag.tone === 'cross'
                                  ? 'bg-violet-50 text-violet-800 ring-1 ring-inset ring-violet-200'
                                  : 'bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-200'
                            }`}
                          >
                            {msg.tag.text}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
