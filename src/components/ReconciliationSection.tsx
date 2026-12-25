import { AlertCircle, ArrowUpRight, CheckCircle2, GitCompare, ShieldAlert } from 'lucide-react';
import { RECONCILIATION_INSIGHTS } from '../data/sceneC';
import type { EvidenceRef } from '../types/copilot';

interface ReconciliationSectionProps {
  onSelectEvidence: (evidence: EvidenceRef) => void;
  activeEvidenceId: string | null;
}

export function ReconciliationSection({
  onSelectEvidence,
  activeEvidenceId,
}: ReconciliationSectionProps) {
  const uniqueAnchorCount = new Set(
    RECONCILIATION_INSIGHTS.flatMap((item) => item.evidences.map((ev) => ev.id)),
  ).size;

  return (
    <section aria-labelledby="step1-heading" className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-sky-600 text-xs font-bold text-white">
              1
            </span>
            <h2 id="step1-heading" className="text-base font-semibold text-slate-900">
              AI 四源交叉核对：认知纠偏与漏项预警
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            自动比对「12/15 原项目卡 + 现场录音 + 手机便签 + 傍晚微信」，揪出 2 项高危偏差、1 组业主禁忌与 1 条跨项目串台消息。
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
          <GitCompare className="h-3.5 w-3.5 text-sky-600" />
          共挂载 {uniqueAnchorCount} 处独立原文锚点
        </span>
      </div>

      <div className="mt-4 space-y-3">
        {RECONCILIATION_INSIGHTS.map((item) => {
          const isCritical = item.severity === 'critical';
          const isWarning = item.severity === 'warning';

          return (
            <article
              key={item.id}
              className={`rounded-xl border p-4 transition-colors ${
                isCritical
                  ? 'border-rose-200/90 bg-rose-50/25'
                  : isWarning
                    ? 'border-amber-200/90 bg-amber-50/25'
                    : 'border-slate-200/90 bg-slate-50/40'
              }`}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                    isCritical
                      ? 'bg-rose-100 text-rose-800'
                      : isWarning
                        ? 'bg-amber-100 text-amber-900'
                        : 'bg-violet-100 text-violet-800'
                  }`}
                >
                  {isCritical ? (
                    <ShieldAlert className="h-3 w-3" />
                  ) : isWarning ? (
                    <AlertCircle className="h-3 w-3" />
                  ) : (
                    <CheckCircle2 className="h-3 w-3" />
                  )}
                  {item.badge}
                </span>
                <h3 className="text-sm font-semibold text-slate-900">{item.title}</h3>
              </div>

              <div className="mt-2.5 grid gap-2 text-xs leading-relaxed sm:grid-cols-2">
                {item.preVisitAssumption && (
                  <div className="rounded-lg border border-slate-200/80 bg-white/80 p-2.5 text-slate-600">
                    <span className="block text-[11px] font-semibold text-slate-400">拜访前旧认知</span>
                    <p className="mt-0.5">{item.preVisitAssumption}</p>
                  </div>
                )}
                <div
                  className={`rounded-lg border border-slate-200/80 bg-white p-2.5 text-slate-800 ${
                    item.preVisitAssumption ? '' : 'sm:col-span-2'
                  }`}
                >
                  <span className="block text-[11px] font-semibold text-sky-700">现场与会后核实真相</span>
                  <p className="mt-0.5">{item.verifiedReality}</p>
                </div>
              </div>

              <p className="mt-2 text-xs font-medium text-slate-700">
                <span className="text-slate-500">推进建议：</span>
                {item.actionGuidance}
              </p>

              {/* 原文证据锚点胶囊 */}
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-slate-200/60 pt-2.5">
                <span className="text-[11px] text-slate-400">点击核对原文：</span>
                {item.evidences.map((ev) => {
                  const isSelected = activeEvidenceId === ev.id;
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      title={ev.quote}
                      onClick={() => onSelectEvidence(ev)}
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-all ${
                        isSelected
                          ? 'border-sky-500 bg-sky-600 text-white shadow-sm'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-800'
                      }`}
                    >
                      {ev.label}
                      <ArrowUpRight className="h-3 w-3 opacity-70" />
                    </button>
                  );
                })}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
