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
      <div className="max-w-lg rounded-2xl border border-zinc-200/80 bg-zinc-100/90 p-3.5 text-zinc-900">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-semibold text-zinc-800">
            林可 · 转交现场材料包（{bundle.shortTitle}）
          </span>
          <span className="font-mono text-[10.5px] text-zinc-400">{timestamp}</span>
        </div>

        <div className="mt-2.5 grid grid-cols-2 gap-1.5">
          {bundle.packetAttachments.map((att, i) => {
            const Icon = ICON_MAP[att.icon];
            return (
              <button
                key={i}
                type="button"
                onClick={() => onInspectSource(caseId, att.sourceTab)}
                className="flex items-center gap-2 rounded-xl border border-zinc-200/70 bg-white px-2.5 py-2 text-left transition-colors hover:border-zinc-300 active:scale-[0.99]"
              >
                <Icon className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium text-zinc-900">
                    {att.title}
                  </span>
                  <span className="block truncate text-[10.5px] text-zinc-400">{att.meta}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
