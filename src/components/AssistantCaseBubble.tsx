import { useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { CASE_BUNDLES } from '../data/scheduleData';
import type {
  ActionItemId,
  CrmDiffItem,
  EvidenceRef,
  ProjectCaseId,
} from '../types/copilot';

export interface CaseActionRowSummary {
  id: ActionItemId;
  title: string;
  meta: string;
  status: 'done' | 'blocked' | 'needs_price' | 'ready';
}

interface AssistantCaseBubbleProps {
  caseId: ProjectCaseId;
  actionRows: CaseActionRowSummary[];
  selectedActionId: ActionItemId | null;
  onSelectAction: (id: ActionItemId) => void;
  crmDiffs: CrmDiffItem[];
  crmSynced: boolean;
  onToggleCrmSync: () => void;
  onOpenCalendar: () => void;
  onJumpToBridgeFix?: () => void;
  reservoirDepthMeters?: string | null;
  onSelectEvidence: (ev: EvidenceRef) => void;
}

export function AssistantCaseBubble({
  caseId,
  actionRows,
  selectedActionId,
  onSelectAction,
  crmDiffs,
  crmSynced,
  onToggleCrmSync,
  onOpenCalendar,
  onJumpToBridgeFix,
  reservoirDepthMeters,
  onSelectEvidence,
}: AssistantCaseBubbleProps) {
  const bundle = CASE_BUNDLES[caseId];
  const [showCrmDiff, setShowCrmDiff] = useState(false);

  return (
    <article className="space-y-3.5">
      {/* 极简无边框秘书正文：干净字体 + 留白 + 行内轻锚点 */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <span className="flex h-5 w-5 items-center justify-center rounded-md bg-zinc-900 text-[10px] font-bold text-white">
            汐
          </span>
          <span className="font-mono text-[11px] font-medium text-zinc-400">
            {bundle.projectCode} · {bundle.shortTitle} 已消化
          </span>
        </div>

        <p className="text-[14.5px] leading-relaxed text-zinc-800">
          {bundle.assistantSummaryLine.split('**').map((chunk, idx) =>
            idx % 2 === 1 ? (
              <strong key={idx} className="font-semibold text-zinc-950">
                {chunk}
              </strong>
            ) : (
              <span key={idx}>{chunk}</span>
            ),
          )}
        </p>

        {/* 3 条极简纠偏要点（无彩色底框，仅细圆点 + 原话脚标） */}
        <ul className="space-y-1.5 pl-0.5 pt-0.5 text-[13px] leading-relaxed text-zinc-600">
          {bundle.reconciliationPoints.map((pt) => {
            const dynamicFact =
              pt.id === 'c-rec-2' && reservoirDepthMeters
                ? `水下拦污栅外缠绕物“如被子大”露旧绳，S2 小爪过小（最新已补齐实测水深约 ${reservoirDepthMeters} 米），一期清杂仍保持留空拒保。`
                : pt.realFact;

            return (
              <li key={pt.id} className="flex items-start gap-2">
                <span
                  className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${
                    pt.tone === 'critical'
                      ? 'bg-rose-500'
                      : pt.tone === 'warning'
                        ? 'bg-amber-500'
                        : 'bg-zinc-400'
                  }`}
                />
                <div>
                  <strong className="font-semibold text-zinc-900">{pt.tag}：</strong>
                  <span>{dynamicFact}</span>
                  <span className="ml-1.5 inline-flex flex-wrap gap-1 align-baseline">
                    {pt.evidences.slice(0, 3).map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        title={ev.quote}
                        onClick={() => onSelectEvidence(ev)}
                        className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10.5px] text-zinc-600 transition-colors hover:bg-zinc-200 hover:text-zinc-950"
                      >
                        {ev.label.replace(/^录音\s*|^微信\s*·\s*|^原项目卡\s*·\s*|^随记\s*/, '')} ↗
                      </button>
                    ))}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {/* 唯一一张干净克制的单行分割待办卡（点击任一行即在焦点画布打开） */}
      <div className="overflow-hidden rounded-2xl border border-zinc-200/90 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)] divide-y divide-zinc-100">
        {actionRows.map((row) => {
          const isSelected = selectedActionId === row.id;
          return (
            <button
              key={row.id}
              type="button"
              onClick={() => onSelectAction(row.id)}
              className={`flex min-h-[54px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors ${
                isSelected ? 'bg-zinc-100/85' : 'hover:bg-zinc-50'
              }`}
            >
              <div className="flex min-w-0 items-center gap-3">
                {row.status === 'done' ? (
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                    <Check className="h-3 w-3" />
                  </span>
                ) : (
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${
                      row.status === 'blocked'
                        ? 'bg-rose-500'
                        : row.status === 'needs_price'
                          ? 'bg-amber-500'
                          : 'bg-emerald-500'
                    }`}
                  />
                )}
                <div className="min-w-0">
                  <p
                    className={`truncate text-[13.5px] font-medium ${
                      row.status === 'done' ? 'text-zinc-400 line-through' : 'text-zinc-900'
                    }`}
                  >
                    {row.title}
                  </p>
                  <p className="truncate text-[11.5px] text-zinc-500">{row.meta}</p>
                </div>
              </div>

              <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-zinc-700">
                {row.status === 'done' ? '已办结' : '打开'}
                <ArrowRight className="h-3.5 w-3.5 text-zinc-400" />
              </span>
            </button>
          );
        })}

        {/* 底部系统同步条：排班周历跳转 + 跨案修表跳转 + CRM 项目卡写回 */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-zinc-50/70 px-4 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenCalendar}
              className="inline-flex items-center gap-1 font-medium text-zinc-700 hover:text-zinc-950"
            >
              <Calendar className="h-3.5 w-3.5 text-zinc-500" />
              排班周历已更新
            </button>

            {caseId === 'sceneC' && onJumpToBridgeFix && (
              <>
                <span className="text-zinc-300">·</span>
                <button
                  type="button"
                  onClick={onJumpToBridgeFix}
                  className="font-medium text-zinc-800 underline decoration-zinc-300 underline-offset-2 hover:decoration-zinc-900"
                >
                  跨案：去修望桐桥 P07 横版 PDF →
                </button>
              </>
            )}

            <span className="text-zinc-300">·</span>
            <button
              type="button"
              onClick={() => setShowCrmDiff((v) => !v)}
              className="inline-flex items-center gap-0.5 text-zinc-500 hover:text-zinc-900"
            >
              CRM 修正 ({crmDiffs.length})
              {showCrmDiff ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleCrmSync}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              crmSynced
                ? 'bg-emerald-100/80 text-emerald-900'
                : 'bg-zinc-900 text-white hover:bg-zinc-800'
            }`}
          >
            {crmSynced && <Check className="h-3 w-3" />}
            {crmSynced ? '已写回 CRM' : '更新项目卡'}
          </button>
        </div>

        {showCrmDiff && (
          <div className="divide-y divide-zinc-100 bg-zinc-50/40 px-4 py-2 text-xs">
            {crmDiffs.map((d) => (
              <div key={d.field} className="py-2">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-zinc-800">{d.field}</span>
                  {d.evidence && (
                    <button
                      type="button"
                      onClick={() => onSelectEvidence(d.evidence!)}
                      className="font-mono text-[10.5px] text-zinc-500 hover:text-zinc-900"
                    >
                      {d.evidence.label} ↗
                    </button>
                  )}
                </div>
                <p className="mt-0.5 text-[11px] text-zinc-400 line-through">{d.before}</p>
                <p className="mt-0.5 text-zinc-800">{d.after}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </article>
  );
}
