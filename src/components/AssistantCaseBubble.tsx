import { useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  CalendarCheck2,
  Check,
  ChevronDown,
  ChevronUp,
  Database,
  Sparkles,
} from 'lucide-react';
import { CASE_BUNDLES, MASTER_SCHEDULE_ITEMS } from '../data/scheduleData';
import type {
  CrmDiffItem,
  EvidenceRef,
  ProjectCaseId,
} from '../types/copilot';

interface AssistantCaseBubbleProps {
  caseId: ProjectCaseId;
  crmDiffs: CrmDiffItem[];
  crmSynced: boolean;
  onToggleCrmSync: () => void;
  confirmedSchedules: Record<string, boolean>;
  onToggleScheduleConfirm: (scheduleId: string) => void;
  onJumpToCase?: (targetCaseId: ProjectCaseId) => void;
  onSelectEvidence: (ev: EvidenceRef) => void;
  children: React.ReactNode;
}

export function AssistantCaseBubble({
  caseId,
  crmDiffs,
  crmSynced,
  onToggleCrmSync,
  confirmedSchedules,
  onToggleScheduleConfirm,
  onJumpToCase,
  onSelectEvidence,
  children,
}: AssistantCaseBubbleProps) {
  const bundle = CASE_BUNDLES[caseId];
  const [showTrace, setShowTrace] = useState(false);
  const [showCrmDiff, setShowCrmDiff] = useState(false);

  const relatedSchedules = MASTER_SCHEDULE_ITEMS.filter(
    (s) => s.caseId === caseId || (caseId === 'sceneC' && s.id === 'sch-b-p07-pdf'),
  );

  return (
    <div className="flex items-start gap-3">
      {/* 小汐头像 */}
      <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 to-sky-700 text-white shadow-sm">
        <Sparkles className="h-4 w-4" />
      </div>

      <div className="min-w-0 flex-1 space-y-3.5">
        {/* 秘书开场与自动处理轨迹胶囊 */}
        <div className="rounded-2xl rounded-tl-md border border-slate-200/90 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-sky-800 ring-1 ring-inset ring-sky-200/80">
              <Check className="h-3 w-3 text-sky-600" />
              小汐已自动消化 4 份材料 · {bundle.projectCode} {bundle.shortTitle}
            </span>
            <button
              type="button"
              onClick={() => setShowTrace((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-slate-700"
            >
              {showTrace ? '收起处理步骤' : '查看自动处理 4 步'}
              {showTrace ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            </button>
          </div>

          {showTrace && (
            <ul className="mt-2.5 space-y-1 rounded-xl bg-slate-50 px-3 py-2.5 text-[11.5px] text-slate-600">
              {bundle.processingSteps.map((step, i) => (
                <li key={i} className="flex items-start gap-1.5">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  <span>{step}</span>
                </li>
              ))}
            </ul>
          )}

          <p className="mt-2.5 text-[14px] leading-relaxed text-slate-800">
            {bundle.assistantSummaryLine.split('**').map((chunk, idx) =>
              idx % 2 === 1 ? (
                <strong key={idx} className="font-semibold text-slate-950">
                  {chunk}
                </strong>
              ) : (
                <span key={idx}>{chunk}</span>
              ),
            )}
          </p>

          {/* 精炼纠偏摘要（每条一行对比 + 可点证据胶囊，不堆砌大框） */}
          <div className="mt-3.5 space-y-2 border-t border-slate-100 pt-3">
            {bundle.reconciliationPoints.map((pt) => (
              <div
                key={pt.id}
                className="rounded-xl bg-slate-50/85 px-3 py-2.5 text-xs leading-relaxed ring-1 ring-inset ring-slate-200/70"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10.5px] font-semibold ${
                      pt.tone === 'critical'
                        ? 'bg-rose-100 text-rose-800'
                        : pt.tone === 'warning'
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-sky-100 text-sky-800'
                    }`}
                  >
                    {pt.tag}
                  </span>
                  <span className="text-slate-400 line-through">{pt.oldBelief}</span>
                </div>
                <p className="mt-1 font-medium text-slate-900">→ {pt.realFact}</p>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {pt.evidences.map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      title={ev.quote}
                      onClick={() => onSelectEvidence(ev)}
                      className="inline-flex items-center gap-0.5 rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 transition-colors hover:border-sky-300 hover:bg-sky-50 hover:text-sky-800"
                    >
                      {ev.label}
                      <ArrowUpRight className="h-2.5 w-2.5 opacity-70" />
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* 排班与跨案自动同步回执条 */}
          {relatedSchedules.length > 0 && (
            <div className="mt-3 rounded-xl border border-indigo-100 bg-indigo-50/45 p-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-950">
                <CalendarCheck2 className="h-4 w-4 text-indigo-600" />
                排班与跨案提醒已自动同步：
              </div>
              <div className="mt-2 space-y-2">
                {relatedSchedules.map((sch) => {
                  const isConfirmed = Boolean(confirmedSchedules[sch.id]);
                  const isCrossBridge = sch.id === 'sch-b-p07-pdf' && caseId === 'sceneC';
                  return (
                    <div
                      key={sch.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/90 px-2.5 py-2 text-xs ring-1 ring-inset ring-indigo-200/60"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[11px] font-semibold text-indigo-700">
                            {sch.dateTimeLabel}
                          </span>
                          <span className="rounded bg-indigo-100/80 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-900">
                            {sch.badge}
                          </span>
                        </div>
                        <p className="mt-0.5 text-slate-800">{sch.title}</p>
                      </div>

                      {isCrossBridge && onJumpToCase ? (
                        <button
                          type="button"
                          onClick={() => onJumpToCase('sceneB')}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-sm hover:bg-indigo-700"
                        >
                          去北洄河修 P07 表
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      ) : sch.actionButtonLabel ? (
                        <button
                          type="button"
                          onClick={() => onToggleScheduleConfirm(sch.id)}
                          className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                            isConfirmed
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                              : 'border-indigo-300 bg-white text-indigo-800 hover:bg-indigo-50'
                          }`}
                        >
                          {isConfirmed && <Check className="h-3 w-3" />}
                          {isConfirmed ? `已登记 · ${sch.actionButtonLabel}` : sch.actionButtonLabel}
                        </button>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 一键写回 CRM 项目卡折叠条 */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={() => setShowCrmDiff((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              <Database className="h-3.5 w-3.5 text-sky-600" />
              {showCrmDiff
                ? `收起 ${bundle.projectCode} 项目卡修正明细`
                : `查看已代拟的 ${bundle.projectCode} 项目卡修正 (${crmDiffs.length} 项)`}
              {showCrmDiff ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>

            <button
              type="button"
              onClick={onToggleCrmSync}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all ${
                crmSynced
                  ? 'border border-emerald-300 bg-emerald-50 text-emerald-800'
                  : 'border border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100'
              }`}
            >
              <Check className="h-3.5 w-3.5" />
              {crmSynced ? '项目卡修正已同步（点此撤回）' : '确认更新系统项目卡'}
            </button>
          </div>

          {showCrmDiff && (
            <div className="mt-2.5 space-y-2">
              {crmDiffs.map((d) => (
                <div
                  key={d.field}
                  className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-2.5 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-800">{d.field}</span>
                    {d.evidence && (
                      <button
                        type="button"
                        onClick={() => onSelectEvidence(d.evidence!)}
                        className="text-[11px] text-sky-700 hover:underline"
                      >
                        {d.evidence.label} ↗
                      </button>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400 line-through">旧：{d.before}</p>
                  <p className="mt-0.5 text-[12px] font-medium text-emerald-950">新：{d.after}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 子节点：已替林可拟好的具体待发事项卡列表 */}
        <div className="space-y-2.5">{children}</div>
      </div>
    </div>
  );
}
