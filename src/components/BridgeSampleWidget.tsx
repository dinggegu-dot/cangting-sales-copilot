import { useState } from 'react';
import {
  AlertOctagon,
  ArrowUpRight,
  Check,
  FileSpreadsheet,
  Lock,
  Printer,
  ShieldCheck,
  SlidersHorizontal,
  Undo2,
} from 'lucide-react';
import { BRIDGE_P07_SAMPLE_ROWS } from '../data/sceneB';
import type {
  BridgeSampleConfig,
  EvidenceRef,
  GuardrailRuleResult,
} from '../types/copilot';

interface BridgeSampleWidgetProps {
  config: BridgeSampleConfig;
  onChangeConfig: (next: BridgeSampleConfig) => void;
  guardrails: GuardrailRuleResult[];
  coverNote: string;
  completed: boolean;
  onToggleComplete: (copyText?: string) => void;
  onSelectEvidence: (ev: EvidenceRef) => void;
}

export function BridgeSampleWidget({
  config,
  onChangeConfig,
  guardrails,
  coverNote,
  completed,
  onToggleComplete,
  onSelectEvidence,
}: BridgeSampleWidgetProps) {
  const [showLabControls, setShowLabControls] = useState(false);
  const [expandedWhenDone, setExpandedWhenDone] = useState(false);

  const failures = guardrails.filter((r) => !r.passed);
  const isBlocked = failures.length > 0;
  const isClipped = config.orientationMode === 'portrait_clipped';

  if (completed && !isBlocked && !expandedWhenDone) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200/90 bg-emerald-50/55 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
            <Check className="h-3.5 w-3.5" />
          </span>
          <div>
            <p className="text-xs font-semibold text-emerald-950">
              《望桐桥 P07 巡查影像索引（样例）》A4 横版防裁切 PDF 已就绪
            </p>
            <p className="text-[11px] text-emerald-700">
              第 7 列「现场备注」完整保留 · 已隐去沧汀署名 · 已同步消除跨案催办提醒
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setExpandedWhenDone(true)}
            className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100/80"
          >
            预览表格
          </button>
          <button
            type="button"
            onClick={() => onToggleComplete()}
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-50"
          >
            <Undo2 className="h-3 w-3" />
            撤回
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`rounded-2xl border bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.03)] ${
        isBlocked ? 'border-rose-300 ring-1 ring-rose-200/60' : 'border-slate-200/90'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-800">
              <FileSpreadsheet className="h-3 w-3" />
              一页交付物 · 发贺旭转交袁工例会
            </span>
            <span className="text-[11px] font-medium text-amber-700">
              联动修复 12/22 17:33 打印缺最右列追催
            </span>
          </div>
          <h4 className="mt-1 text-sm font-semibold text-slate-900">
            《望桐桥巡查影像索引（P07 样例）》7 列 PDF 版式与白牌预览
          </h4>
        </div>

        {isBlocked ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 ring-1 ring-inset ring-rose-200">
            <AlertOctagon className="h-3 w-3" />
            存在 {failures.length} 处交付隐患
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200/80">
            <ShieldCheck className="h-3.5 w-3.5" />
            A4横版7列完整 · 白牌合规
          </span>
        )}
      </div>

      {/* 核心版式一键切换条：直观对比许工反馈的“竖版缺最右第7列”与小汐自动修复的“A4横版” */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-2 ring-1 ring-inset ring-slate-200/75">
        <div className="flex flex-wrap items-center gap-1.5">
          <Printer className="ml-1 h-3.5 w-3.5 text-slate-500" />
          <span className="text-[11px] font-medium text-slate-600">打印分页：</span>
          <button
            type="button"
            onClick={() => onChangeConfig({ ...config, orientationMode: 'landscape_fixed' })}
            className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-all ${
              !isClipped
                ? 'bg-white text-sky-800 shadow-sm ring-1 ring-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            ✅ A4 横向自适应（7 列完整）
          </button>
          <button
            type="button"
            onClick={() => onChangeConfig({ ...config, orientationMode: 'portrait_clipped' })}
            className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-all ${
              isClipped
                ? 'bg-rose-600 text-white shadow-sm'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            复现原问题：A4 竖版（第7列裁切）
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowLabControls((v) => !v)}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-white"
        >
          <SlidersHorizontal className="h-3 w-3" />
          {showLabControls ? '收起白牌/红线测试' : '测试白牌与盖章红线'}
        </button>
      </div>

      {/* 按需展开的白牌/水印/病害等级红线测试开关 */}
      {showLabControls && (
        <div className="mt-2 flex flex-wrap gap-2 rounded-xl border border-amber-200/80 bg-amber-50/55 px-3 py-2 text-xs">
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-slate-800">
            <input
              type="checkbox"
              checked={config.hideCompanyLogo}
              onChange={(e) => onChangeConfig({ ...config, hideCompanyLogo: e.target.checked })}
              className="rounded border-slate-300 text-sky-600"
            />
            隐藏沧汀公司名（白牌）
          </label>
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-slate-800">
            <input
              type="checkbox"
              checked={config.showSampleWatermark}
              onChange={(e) => onChangeConfig({ ...config, showSampleWatermark: e.target.checked })}
              className="rounded border-slate-300 text-sky-600"
            />
            打“样例”水印防误会进场
          </label>
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-rose-800">
            <input
              type="checkbox"
              checked={config.includeDefectGradeConclusion}
              onChange={(e) =>
                onChangeConfig({ ...config, includeDefectGradeConclusion: e.target.checked })
              }
              className="rounded border-slate-300 text-rose-600"
            />
            试踩雷：加写“Ⅲ类病害评定结论”
          </label>
        </div>
      )}

      {/* 异常时浮现具体拦截依据 */}
      {failures.length > 0 && (
        <div className="mt-3 space-y-1.5">
          {failures.map((f) => (
            <div
              key={f.ruleId}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50/90 px-3 py-2 text-xs text-rose-950"
            >
              <span>
                <strong>⛔ {f.title}：</strong>
                {f.rationale}
              </span>
              <button
                type="button"
                onClick={() => onSelectEvidence(f.evidence)}
                className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-white px-2 py-0.5 text-[11px] font-medium text-rose-800 hover:bg-rose-50"
              >
                {f.evidence.label}
                <ArrowUpRight className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* 仿真 A4 纸张一页样例表预览（还原许嘉禾 7 列格式！） */}
      <div className="relative mt-3 overflow-hidden rounded-xl border border-slate-300 bg-slate-100/70 p-3">
        <div className="relative rounded-lg border border-slate-200 bg-white p-3 shadow-sm">
          {/* 页眉 */}
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
            <div>
              <p className="text-xs font-bold text-slate-900">
                北洄河跨河桥梁水下巡查影像索引表
                {config.showSampleWatermark && (
                  <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                    样例 · 往期演示素材（尚未进场实拍）
                  </span>
                )}
              </p>
              <p className="text-[10px] text-slate-500">
                对应图纸：《最终确认版二》第 17 页（已校准平面图上下游印反方位）
              </p>
            </div>
            {!config.hideCompanyLogo ? (
              <span className="rounded bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800 ring-1 ring-rose-300">
                ⚠️ 沧汀水下科技 · 汐眼S2团队制表
              </span>
            ) : (
              <span className="text-[10px] text-slate-400">（白牌无厂商署名 · 供渠道汇报使用）</span>
            )}
          </div>

          {/* 7 列真实表结构 */}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] border-collapse text-left text-[11px]">
              <thead>
                <tr className="bg-slate-50 text-slate-700">
                  <th className="border border-slate-200 px-2 py-1.5 font-semibold">桥名</th>
                  <th className="border border-slate-200 px-2 py-1.5 font-semibold">桥墩编号</th>
                  <th className="border border-slate-200 px-2 py-1.5 font-semibold">朝向</th>
                  <th className="border border-slate-200 px-2 py-1.5 font-semibold">拍摄时间</th>
                  <th className="border border-slate-200 px-2 py-1.5 font-semibold">原始文件名</th>
                  <th className="border border-slate-200 px-2 py-1.5 font-semibold">视频时间点</th>
                  <th
                    className={`border px-2 py-1.5 font-semibold transition-all ${
                      isClipped
                        ? 'border-rose-300 bg-rose-50/90 text-rose-400 line-through'
                        : 'border-emerald-300 bg-emerald-50/50 text-emerald-950'
                    }`}
                  >
                    现场备注 {isClipped ? '(竖版打印被裁!)' : '(第7列·完整)'}
                  </th>
                </tr>
              </thead>
              <tbody>
                {BRIDGE_P07_SAMPLE_ROWS.map((row, idx) => (
                  <tr key={idx} className="text-slate-800">
                    <td className="border border-slate-200 px-2 py-1.5 font-medium">{row.bridgeName}</td>
                    <td className="border border-slate-200 px-2 py-1.5 font-mono font-semibold text-sky-800">
                      {row.pierNo}
                    </td>
                    <td className="border border-slate-200 px-2 py-1.5">{row.orientation}</td>
                    <td className="border border-slate-200 px-2 py-1.5 font-mono text-[10.5px]">
                      {row.captureTime}
                    </td>
                    <td className="border border-slate-200 px-2 py-1.5 font-mono text-[10.5px]">
                      {row.rawFileName}
                    </td>
                    <td className="border border-slate-200 px-2 py-1.5 font-mono text-[10.5px] font-semibold text-sky-700">
                      ▶ {row.videoTimestamp}
                    </td>
                    <td
                      className={`border px-2 py-1.5 transition-all ${
                        isClipped
                          ? 'border-rose-200 bg-rose-50/60 text-rose-300 opacity-45'
                          : 'border-slate-200 bg-white text-slate-800'
                      }`}
                    >
                      {config.includeDefectGradeConclusion
                        ? '⚠️ 评定结论：桩基局部Ⅲ类病害，建议限期加固签章'
                        : row.fieldNote}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* 底部发送/导出操作 */}
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-slate-500">
          附回执话术：已向贺工说明调为 A4 横版解决第 7 列缺失，并保持白牌与无病害结论。
        </span>
        <button
          type="button"
          disabled={isBlocked}
          onClick={() => {
            setExpandedWhenDone(false);
            onToggleComplete(coverNote);
          }}
          className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold shadow-sm transition-all active:scale-[0.985] ${
            isBlocked
              ? 'cursor-not-allowed bg-slate-100 text-slate-400 ring-1 ring-inset ring-slate-200'
              : 'bg-sky-600 text-white hover:bg-sky-700'
          }`}
        >
          {isBlocked ? (
            <>
              <Lock className="h-3.5 w-3.5" />
              修复上方版式/红线后导出
            </>
          ) : (
            <>
              <Check className="h-3.5 w-3.5" />
              复制横版 PDF 回执并办结
            </>
          )}
        </button>
      </div>
    </div>
  );
}
