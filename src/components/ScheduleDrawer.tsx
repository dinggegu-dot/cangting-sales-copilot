import { useEffect } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  Check,
  Cpu,
  RouteOff,
  X,
} from 'lucide-react';
import { MASTER_SCHEDULE_ITEMS } from '../data/scheduleData';
import type { EvidenceRef, ProjectCaseId } from '../types/copilot';

interface ScheduleDrawerProps {
  open: boolean;
  onClose: () => void;
  droppedCases: ProjectCaseId[];
  confirmedSchedules: Record<string, boolean>;
  onToggleConfirm: (id: string) => void;
  bridgePdfFixed: boolean;
  onJumpOrDropCase: (caseId: ProjectCaseId) => void;
  onSelectEvidence: (ev: EvidenceRef) => void;
}

export function ScheduleDrawer({
  open,
  onClose,
  droppedCases,
  confirmedSchedules,
  onToggleConfirm,
  bridgePdfFixed,
  onJumpOrDropCase,
  onSelectEvidence,
}: ScheduleDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const groups: Array<{
    title: string;
    subtitle: string;
    icon: typeof RouteOff;
    filter: (cat: string) => boolean;
  }> = [
    {
      title: '外勤免跑与防撞车提醒',
      subtitle: '小汐通过微信与录音自动识别并拦截的白跑行程',
      icon: RouteOff,
      filter: (cat) => cat === 'trip_saved',
    },
    {
      title: '本周客户承诺与跨案紧急死线',
      subtitle: '按对方外出或开会截点自动排序',
      icon: CalendarClock,
      filter: (cat) => cat === 'cross_urgent' || cat === 'reply_deadline',
    },
    {
      title: '沧汀内部工程样机 & 研发评估排班池',
      subtitle: '对接工程团队样机档期与研发定制工具边界评估',
      icon: Cpu,
      filter: (cat) => cat === 'engineering_dispatch',
    },
  ];

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 backdrop-blur-[1px] sm:items-center sm:justify-end"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="schedule-drawer-title"
        onClick={(e) => e.stopPropagation()}
        className="flex h-[84vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:h-full sm:rounded-none"
      >
        <div className="flex justify-center pt-2 sm:hidden">
          <span className="h-1.5 w-10 rounded-full bg-slate-300" />
        </div>

        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div>
            <h2 id="schedule-drawer-title" className="text-base font-semibold text-slate-900">
              跨三案排班提醒与工程资源协同表
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              统合湾屿理工（A）、北洄河桥梁（B）、砚湖水库（C）的外勤防撞车与样机排期
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭排班表"
            className="rounded-xl bg-slate-100 p-2 text-slate-600 hover:bg-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {groups.map((grp) => {
            const Icon = grp.icon;
            const items = MASTER_SCHEDULE_ITEMS.filter((i) => grp.filter(i.category));
            return (
              <section key={grp.title} className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <Icon className="h-4 w-4 text-sky-600" />
                  <div>
                    <h3 className="text-xs font-bold text-slate-900">{grp.title}</h3>
                    <p className="text-[11px] text-slate-500">{grp.subtitle}</p>
                  </div>
                </div>

                <div className="space-y-2">
                  {items.map((item) => {
                    const isCaseDropped = droppedCases.includes(item.caseId);
                    const isDone =
                      item.id === 'sch-b-p07-pdf'
                        ? bridgePdfFixed
                        : Boolean(confirmedSchedules[item.id]);

                    return (
                      <div
                        key={item.id}
                        className={`rounded-2xl border p-3.5 text-xs transition-all ${
                          isDone
                            ? 'border-emerald-200 bg-emerald-50/45'
                            : 'border-slate-200 bg-slate-50/60'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[11px] font-bold text-sky-800">
                              {item.dateTimeLabel}
                            </span>
                            <span className="rounded bg-white px-1.5 py-0.5 text-[10.5px] font-semibold text-slate-700 ring-1 ring-slate-200">
                              {item.projectShort} · {item.projectCode}
                            </span>
                            <span className="rounded bg-sky-100/80 px-1.5 py-0.5 text-[10.5px] font-semibold text-sky-900">
                              {item.badge}
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onSelectEvidence(item.evidence);
                            }}
                            className="inline-flex items-center gap-0.5 text-[11px] font-medium text-slate-500 hover:text-sky-700"
                          >
                            {item.evidence.label}
                            <ArrowUpRight className="h-3 w-3" />
                          </button>
                        </div>

                        <p className="mt-1.5 text-[13px] font-semibold text-slate-900">{item.title}</p>
                        <p className="mt-0.5 text-[11.5px] leading-relaxed text-slate-600">
                          {item.detail}
                        </p>

                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                          {!isCaseDropped ? (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onJumpOrDropCase(item.caseId);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-sky-700"
                            >
                              把 {item.projectShort} 材料包发给小汐处理
                              <ArrowRight className="h-3 w-3" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onJumpOrDropCase(item.caseId);
                              }}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 hover:underline"
                            >
                              定位到该案件对话卡片 →
                            </button>
                          )}

                          {item.actionButtonLabel && (
                            <button
                              type="button"
                              onClick={() => {
                                if (item.id === 'sch-b-p07-pdf') {
                                  onClose();
                                  onJumpOrDropCase('sceneB');
                                } else {
                                  onToggleConfirm(item.id);
                                }
                              }}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${
                                isDone
                                  ? 'border-emerald-300 bg-emerald-100/70 text-emerald-900'
                                  : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                              }`}
                            >
                              {isDone && <Check className="h-3 w-3" />}
                              {item.id === 'sch-b-p07-pdf'
                                ? bridgePdfFixed
                                  ? 'P07 横版 PDF 已办结'
                                  : '去北洄河修表'
                                : isDone
                                  ? `已确认 · ${item.actionButtonLabel}`
                                  : item.actionButtonLabel}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
