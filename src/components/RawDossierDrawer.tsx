import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  MessageSquare,
  Mic,
  Sparkles,
  StickyNote,
  X,
} from 'lucide-react';
import { CASE_BUNDLES, CASE_ORDER } from '../data/scheduleData';
import type { EvidenceRef, ProjectCaseId, SourceType } from '../types/copilot';

interface RawDossierDrawerProps {
  open: boolean;
  onClose: () => void;
  activeCaseId: ProjectCaseId;
  onSelectCaseId: (id: ProjectCaseId) => void;
  activeSource: SourceType;
  onSelectSource: (source: SourceType) => void;
  highlightedTargetId: string | null;
  activeEvidence: EvidenceRef | null;
  showResolvedAsr: boolean;
  onToggleResolvedAsr: () => void;
  hasOverlayModalOpen?: boolean;
}

const SOURCE_TABS: Array<{
  key: SourceType;
  label: string;
  icon: typeof FileText;
}> = [
  { key: 'transcript', label: '录音转写', icon: Mic },
  { key: 'wechat', label: '微信/附件', icon: MessageSquare },
  { key: 'memo', label: '手机随记', icon: StickyNote },
  { key: 'card', label: '原项目卡', icon: FileText },
];

const SPEAKER_BADGE_STYLES = {
  amber: 'bg-amber-50 text-amber-800 border-amber-200',
  sky: 'bg-sky-50 text-sky-800 border-sky-200',
  emerald: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  violet: 'bg-violet-50 text-violet-800 border-violet-200',
};

export function RawDossierDrawer({
  open,
  onClose,
  activeCaseId,
  onSelectCaseId,
  activeSource,
  onSelectSource,
  highlightedTargetId,
  activeEvidence,
  showResolvedAsr,
  onToggleResolvedAsr,
  hasOverlayModalOpen = false,
}: RawDossierDrawerProps) {
  const bundle = CASE_BUNDLES[activeCaseId];
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [isDesktopXl, setIsDesktopXl] = useState<boolean>(
    () => typeof window !== 'undefined' && window.innerWidth >= 1280,
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia('(min-width: 1280px)');
    const update = () => setIsDesktopXl(mql.matches);
    update();
    mql.addEventListener('change', update);
    return () => mql.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (!open || !highlightedTargetId) return;
    const timer = window.setTimeout(() => {
      const container = scrollRef.current;
      const el =
        container?.querySelector<HTMLElement>(`#source-anchor-${highlightedTargetId}`) ??
        document.getElementById(`source-anchor-${highlightedTargetId}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [open, isDesktopXl, activeCaseId, activeSource, highlightedTargetId]);

  useEffect(() => {
    if (!open || isDesktopXl || hasOverlayModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, isDesktopXl, hasOverlayModalOpen, onClose]);

  if (!open) return null;

  const panelContent = (
    <div className="flex h-full flex-col bg-white">
      {!isDesktopXl && (
        <div className="flex justify-center pt-2 pb-0.5">
          <span className="h-1.5 w-10 rounded-full bg-slate-300" />
        </div>
      )}

      <div className="border-b border-slate-100 px-4 pt-2.5 pb-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold text-slate-900">原始材料档案核对</h3>
            <p className="truncate text-[11px] text-slate-500">
              {activeEvidence ? `已定位：${activeEvidence.label}` : '四源真实记录与 AI 说话人还原对照'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭原材抽屉"
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200"
          >
            <X className="h-4 w-4" />
            {!isDesktopXl && <span>关闭</span>}
          </button>
        </div>

        <div className="mt-2.5 flex gap-1.5 overflow-x-auto pb-0.5">
          {CASE_ORDER.map((cid) => {
            const b = CASE_BUNDLES[cid];
            const selected = cid === activeCaseId;
            return (
              <button
                key={cid}
                type="button"
                onClick={() => onSelectCaseId(cid)}
                className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                  selected
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {b.avatarEmoji} {b.shortTitle}
              </button>
            );
          })}
        </div>

        <div role="tablist" className="mt-2.5 grid grid-cols-4 gap-1">
          {SOURCE_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeSource === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectSource(tab.key)}
                className={`flex items-center justify-center gap-1 rounded-xl border py-2 text-xs font-semibold transition-all ${
                  active
                    ? 'border-sky-400 bg-sky-50 text-sky-900 shadow-sm'
                    : 'border-slate-200/70 bg-slate-50/70 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${active ? 'text-sky-600' : 'text-slate-400'}`} />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-3.5">
        {activeSource === 'transcript' && (
          <div className="space-y-2.5">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-[11px] text-slate-600">{bundle.transcriptHeader}</p>
                  {bundle.transcriptEnvNote && (
                    <p className="mt-0.5 text-[11px] font-medium text-amber-700">
                      {bundle.transcriptEnvNote}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={onToggleResolvedAsr}
                  aria-pressed={showResolvedAsr}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                    showResolvedAsr
                      ? 'border-sky-600 bg-sky-600 text-white'
                      : 'border-slate-300 bg-white text-slate-700'
                  }`}
                >
                  <Sparkles className="h-3 w-3" />
                  {showResolvedAsr ? 'AI 说话人还原：开' : '看原始转写'}
                </button>
              </div>
              {showResolvedAsr && (
                <div className="mt-2 grid grid-cols-2 gap-1.5 border-t border-slate-200/80 pt-2">
                  {bundle.speakers.map((sp) => (
                    <div
                      key={sp.raw}
                      className={`rounded-lg border px-2 py-1 text-[11px] ${SPEAKER_BADGE_STYLES[sp.tone]}`}
                    >
                      <span className="font-mono opacity-75">{sp.raw} → </span>
                      <strong>{sp.name}</strong>
                      <span className="block truncate text-[10px] opacity-85">{sp.role}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {bundle.transcriptSegments.map((seg) => {
              const isHighlighted = highlightedTargetId === seg.id;
              return (
                <div
                  key={seg.id}
                  id={`source-anchor-${seg.id}`}
                  className={`rounded-xl border p-2.5 transition-all ${
                    isHighlighted
                      ? 'evidence-highlight border-sky-400'
                      : 'border-slate-200/80 bg-white'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[11px] text-slate-400">{seg.timestamp}</span>
                    {showResolvedAsr ? (
                      <>
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[11px] font-semibold ${
                            SPEAKER_BADGE_STYLES[seg.speakerTone]
                          }`}
                        >
                          {seg.resolvedSpeaker}
                        </span>
                        <span className="text-[11px] text-slate-500">{seg.resolvedRole}</span>
                      </>
                    ) : (
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-700">
                        {seg.rawSpeaker}
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-slate-800">{seg.rawText}</p>
                  {showResolvedAsr &&
                    seg.corrections?.map((c) => (
                      <span
                        key={c.raw}
                        className="mt-1.5 inline-block rounded bg-amber-50 px-2 py-0.5 text-[11px] text-amber-900 ring-1 ring-inset ring-amber-200"
                      >
                        纠错：「{c.raw}」→ <strong>「{c.corrected}」</strong>
                      </span>
                    ))}
                  {showResolvedAsr && seg.resolvedNote && (
                    <p className="mt-1.5 border-l-2 border-sky-400 pl-2 text-xs text-sky-900">
                      {seg.resolvedNote}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {activeSource === 'wechat' && (
          <div className="space-y-3.5">
            {bundle.excelAttachment && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-950">
                  <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                  随附表格：{bundle.excelAttachment.fileName}
                </div>
                <p className="mt-0.5 text-[11px] text-emerald-800">{bundle.excelAttachment.caption}</p>
                <div className="mt-2 overflow-x-auto rounded-lg border border-emerald-200 bg-white">
                  <table className="w-full min-w-[460px] border-collapse text-left text-[11px]">
                    <thead className="bg-slate-50 text-slate-700">
                      <tr>
                        {bundle.excelAttachment.headers.map((h, idx) => (
                          <th key={idx} className="border border-slate-200 px-2 py-1 font-semibold">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {bundle.excelAttachment.rows.map((r, rIdx) => (
                        <tr key={rIdx}>
                          {r.map((cell, cIdx) => (
                            <td key={cIdx} className="border border-slate-200 px-2 py-1 text-slate-700">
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
              <div key={th.id} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                <div className="mb-2 border-b border-slate-200/80 pb-1.5">
                  <p className="text-xs font-semibold text-slate-900">{th.contactName}</p>
                  <p className="text-[11px] text-slate-500">
                    {th.contactRole} · {th.dateLabel}
                  </p>
                </div>
                <div className="space-y-2">
                  {th.messages.map((m) => {
                    const isHighlighted = highlightedTargetId === m.id;
                    return (
                      <div
                        key={m.id}
                        id={`source-anchor-${m.id}`}
                        className={`rounded-xl border p-2.5 transition-all ${
                          isHighlighted
                            ? 'evidence-highlight border-sky-400'
                            : m.isSelf
                              ? 'border-sky-200/70 bg-sky-50/50'
                              : 'border-slate-200/80 bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-800">{m.sender}</span>
                          <span className="font-mono text-[11px] text-slate-400">{m.time}</span>
                        </div>
                        <p className="mt-1 text-[13px] leading-relaxed text-slate-800">{m.text}</p>
                        {m.tag && (
                          <span className="mt-1.5 inline-block rounded bg-amber-50 px-2 py-0.5 text-[10.5px] font-medium text-amber-900 ring-1 ring-inset ring-amber-200">
                            {m.tag.text}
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

        {activeSource === 'memo' && (
          <div className="space-y-2">
            {bundle.memos.map((memo) => {
              const isHighlighted = highlightedTargetId === memo.id;
              return (
                <div
                  key={memo.id}
                  id={`source-anchor-${memo.id}`}
                  className={`rounded-xl border p-3 transition-all ${
                    isHighlighted ? 'evidence-highlight border-sky-400' : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs text-slate-400">#{memo.lineNo}</span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-800">
                      {memo.status === 'answered_later' && <CheckCircle2 className="h-3 w-3" />}
                      {memo.statusLabel}
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-medium text-slate-900">{memo.text}</p>
                  <p className="mt-1 text-xs text-slate-600">{memo.aiNote}</p>
                </div>
              );
            })}
          </div>
        )}

        {activeSource === 'card' && (
          <div className="space-y-2.5">
            <div className="rounded-xl border border-amber-200 bg-amber-50/60 px-3 py-2 text-xs text-amber-900">
              拜访前系统旧记录（保存于 {bundle.originalCardSavedAt}）
            </div>
            {bundle.originalCardFields.map((f) => {
              const isHighlighted = highlightedTargetId === f.id;
              return (
                <div
                  key={f.id}
                  id={`source-anchor-${f.id}`}
                  className={`rounded-xl border p-3 transition-all ${
                    isHighlighted
                      ? 'evidence-highlight border-sky-400'
                      : f.isDisputed
                        ? 'border-rose-200 bg-rose-50/30'
                        : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500">{f.label}</span>
                    {f.isDisputed && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10.5px] font-semibold text-rose-700">
                        <AlertTriangle className="h-3 w-3" />
                        现场已纠偏
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-slate-900">{f.value}</p>
                  {f.disputeHint && (
                    <p className="mt-1.5 rounded-lg bg-white px-2.5 py-1.5 text-xs text-rose-800 ring-1 ring-inset ring-rose-200/70">
                      {f.disputeHint}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );

  // 严格按当前视口仅挂载唯一一份 DOM 树，彻底消除重复 ID 导致手机端 scrollIntoView 失效
  if (isDesktopXl) {
    return (
      <aside
        aria-label="原始材料核对伴随窗"
        className="h-[calc(100dvh-3.5rem)] w-[410px] shrink-0 border-l border-slate-200/90 bg-white"
      >
        {panelContent}
      </aside>
    );
  }

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 backdrop-blur-[1px]"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="原始材料核对抽屉"
        onClick={(e) => e.stopPropagation()}
        className="h-[78dvh] w-full max-w-2xl overflow-hidden rounded-t-3xl bg-white shadow-2xl"
      >
        {panelContent}
      </div>
    </div>
  );
}
