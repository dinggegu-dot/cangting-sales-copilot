import { FileSpreadsheet, FileText, MessageSquare, Mic, StickyNote } from 'lucide-react';
import { CASE_BUNDLES } from '../data/scheduleData';
import type { ProjectCaseId, SourceType } from '../types/copilot';

interface ForwardedPacketBubbleProps {
  caseId: ProjectCaseId;
  timestamp: string;
  onInspectSource: (caseId: ProjectCaseId, source: SourceType) => void;
}

const ICON_MAP = {
  audio: Mic,
  memo: StickyNote,
  wechat: MessageSquare,
  excel: FileSpreadsheet,
  card: FileText,
};

export function ForwardedPacketBubble({
  caseId,
  timestamp,
  onInspectSource,
}: ForwardedPacketBubbleProps) {
  const bundle = CASE_BUNDLES[caseId];

  return (
    <div className="flex justify-end">
      <div className="max-w-xl rounded-2xl rounded-tr-md bg-sky-600 p-3.5 text-white shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-semibold">
            林可 · 甩给小汐一组现场碎片材料（{bundle.shortTitle}）
          </span>
          <span className="font-mono text-[10.5px] text-sky-100/90">{timestamp}</span>
        </div>
        <p className="mt-1 text-[13px] text-sky-50">
          小汐，帮我把刚收到的 {bundle.shortTitle}（{bundle.projectCode}）录音、随手记和微信一块理一下，该改的卡、该排的班和要回的消息帮我备好。
        </p>

        {/* 4 份原始附件卡片（点任意一张即可打开原材抽屉对照原文） */}
        <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {bundle.packetAttachments.map((att, i) => {
            const Icon = ICON_MAP[att.icon];
            return (
              <button
                key={i}
                type="button"
                onClick={() => onInspectSource(caseId, att.sourceTab)}
                className="flex items-center gap-2 rounded-xl bg-white/15 px-2.5 py-2 text-left transition-colors hover:bg-white/25 active:scale-[0.99]"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/20">
                  <Icon className="h-3.5 w-3.5 text-white" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold text-white">
                    {att.title}
                  </span>
                  <span className="block truncate text-[10.5px] text-sky-100">{att.meta}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
