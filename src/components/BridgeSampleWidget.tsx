import { useState } from 'react';
import {
  AlertOctagon,
  ArrowUpRight,
  Check,
  Lock,
  Printer,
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
  onTriggerPrintPdf: () => void;
  onSelectEvidence: (ev: EvidenceRef) => void;
}

export function BridgeSampleWidget({
  config,
  onChangeConfig,
  guardrails,
  coverNote,
  completed,
  onToggleComplete,
  onTriggerPrintPdf,
  onSelectEvidence,
}: BridgeSampleWidgetProps) {
  const [showLabControls, setShowLabControls] = useState(false);

  const failures = guardrails.filter((r) => !r.passed);
  const isBlocked = failures.length > 0;
  const isClipped = config.orientationMode === 'portrait_clipped';

  return (
    <div className="space-y-4">
      {/* 标题与状态点 */}
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-zinc-100 pb-3">
        <div>
          <span className="text-[11px] font-medium text-zinc-500">
            一页交付物画布 · 发贺旭转交袁工例会
          </span>
          <h3 className="mt-0.5 text-base font-semibold text-zinc-900">
            《望桐桥巡查影像索引（P07 样例）》A4 PDF
          </h3>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-800">
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              isBlocked ? 'bg-rose-500' : 'bg-emerald-500'
            }`}
          />
          {isBlocked ? `拦截 ${failures.length} 处隐患` : '7列横版完整 · 白牌合规'}
        </span>
      </div>

      {/* 版式与白牌红线实验控制栏 */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-zinc-100/80 p-1.5">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => onChangeConfig({ ...config, orientationMode: 'landscape_fixed' })}
            className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all ${
              !isClipped
                ? 'bg-white text-zinc-900 shadow-sm'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            A4 横版自适应（7列完整）
          </button>
          <button
            type="button"
            onClick={() => onChangeConfig({ ...config, orientationMode: 'portrait_clipped' })}
            className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all ${
              isClipped
                ? 'bg-rose-600 text-white shadow-sm'
                : 'text-zinc-500 hover:text-zinc-900'
            }`}
          >
            对比原故障：A4 竖版（裁第7列）
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowLabControls((v) => !v)}
          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-600 hover:bg-white"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          {showLabControls ? '收起红线开关' : '测试白牌/盖章红线'}
        </button>
      </div>

      {showLabControls && (
        <div className="flex flex-wrap gap-3 rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs">
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-zinc-800">
            <input
              type="checkbox"
              checked={config.hideCompanyLogo}
              onChange={(e) => onChangeConfig({ ...config, hideCompanyLogo: e.target.checked })}
              className="rounded border-zinc-300 text-zinc-900"
            />
            隐藏沧汀署名（白牌）
          </label>
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-zinc-800">
            <input
              type="checkbox"
              checked={config.showSampleWatermark}
              onChange={(e) => onChangeConfig({ ...config, showSampleWatermark: e.target.checked })}
              className="rounded border-zinc-300 text-zinc-900"
            />
            打“样例”水印防误判进场
          </label>
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-rose-700">
            <input
              type="checkbox"
              checked={config.includeDefectGradeConclusion}
              onChange={(e) =>
                onChangeConfig({ ...config, includeDefectGradeConclusion: e.target.checked })
              }
              className="rounded border-zinc-300 text-rose-600"
            />
            试踩雷：混写“Ⅲ类病害结论”
          </label>
        </div>
      )}

      {failures.length > 0 && (
        <div className="space-y-1.5">
          {failures.map((f) => (
            <div
              key={f.ruleId}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-2 text-xs text-rose-950"
            >
              <span className="flex items-center gap-1.5">
                <AlertOctagon className="h-3.5 w-3.5 shrink-0 text-rose-600" />
                <span>
                  <strong>{f.title}：</strong>
                  {f.rationale}
                </span>
              </span>
              <button
                type="button"
                onClick={() => onSelectEvidence(f.evidence)}
                className="inline-flex items-center gap-0.5 text-[11px] font-medium text-rose-800 underline"
              >
                {f.evidence.label}
                <ArrowUpRight className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* 仿真 A4 纸面画布 */}
      <div className="rounded-2xl border border-zinc-200 bg-zinc-100/75 p-3">
        <div className="rounded-xl border border-zinc-200/90 bg-white p-4 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-2.5">
            <div>
              <p className="text-xs font-bold text-zinc-900">
                北洄河跨河桥梁水下巡查影像索引表
                {config.showSampleWatermark && (
                  <span className="ml-2 rounded border border-zinc-300 bg-zinc-50 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-700">
                    样例 · 非实拍
                  </span>
                )}
              </p>
              <p className="mt-0.5 text-[10.5px] text-zinc-500">
                对应《最终确认版二》第 17 页（已校准平面图上下游印反）
              </p>
            </div>
            {!config.hideCompanyLogo ? (
              <span className="rounded bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800">
                ⚠️ 沧汀水下科技制表
              </span>
            ) : (
              <span className="text-[10px] text-zinc-400">白牌无厂商署名</span>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[580px] border-collapse text-left text-[11px]">
              <thead>
                <tr className="bg-zinc-50 text-zinc-700">
                  <th className="border border-zinc-200 px-2 py-1.5 font-semibold">桥名</th>
                  <th className="border border-zinc-200 px-2 py-1.5 font-semibold">桥墩编号</th>
                  <th className="border border-zinc-200 px-2 py-1.5 font-semibold">朝向</th>
                  <th className="border border-zinc-200 px-2 py-1.5 font-semibold">拍摄时间</th>
                  <th className="border border-zinc-200 px-2 py-1.5 font-semibold">原始文件名</th>
                  <th className="border border-zinc-200 px-2 py-1.5 font-semibold">视频时间点</th>
                  <th
                    className={`border px-2 py-1.5 font-semibold transition-all ${
                      isClipped
                        ? 'border-rose-300 bg-rose-50 text-rose-400 line-through'
                        : 'border-zinc-300 bg-zinc-100/80 text-zinc-900'
                    }`}
                  >
                    现场备注 {isClipped ? '(打印被裁!)' : '(第7列)'}
                  </th>
                </tr>
              </thead>
              <tbody>
                {BRIDGE_P07_SAMPLE_ROWS.map((row, idx) => (
                  <tr key={idx} className="text-zinc-800">
                    <td className="border border-zinc-200 px-2 py-1.5 font-medium">{row.bridgeName}</td>
                    <td className="border border-zinc-200 px-2 py-1.5 font-mono font-semibold">
                      {row.pierNo}
                    </td>
                    <td className="border border-zinc-200 px-2 py-1.5">{row.orientation}</td>
                    <td className="border border-zinc-200 px-2 py-1.5 font-mono text-[10.5px]">
                      {row.captureTime}
                    </td>
                    <td className="border border-zinc-200 px-2 py-1.5 font-mono text-[10.5px]">
                      {row.rawFileName}
                    </td>
                    <td className="border border-zinc-200 px-2 py-1.5 font-mono text-[10.5px] font-semibold">
                      ▶ {row.videoTimestamp}
                    </td>
                    <td
                      className={`border px-2 py-1.5 transition-all ${
                        isClipped
                          ? 'border-rose-200 bg-rose-50/50 text-rose-300 opacity-40'
                          : 'border-zinc-200 bg-white text-zinc-800'
                      }`}
                    >
                      {config.includeDefectGradeConclusion
                        ? '⚠️ 评定结论：桩基局部Ⅲ类病害，建议限期加固'
                        : row.fieldNote}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* 随附回执话术预览 */}
      <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3 text-xs leading-relaxed text-zinc-700">
        <span className="mb-1 block text-[11px] font-semibold text-zinc-400">随 PDF 发贺旭微信回执：</span>
        <p className="whitespace-pre-wrap">{coverNote}</p>
      </div>

      {/* 双动作栏：真打印导出 A4 横版 PDF + 复制回执办结 */}
      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
        <button
          type="button"
          disabled={isBlocked}
          onClick={onTriggerPrintPdf}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-800 transition-colors hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Printer className="h-3.5 w-3.5" />
          导出 / 打印 A4 横版 PDF
        </button>

        <button
          type="button"
          disabled={isBlocked}
          onClick={() => onToggleComplete(coverNote)}
          className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition-all active:scale-[0.985] ${
            isBlocked
              ? 'cursor-not-allowed bg-zinc-100 text-zinc-400'
              : completed
                ? 'border border-zinc-300 bg-zinc-100 text-zinc-800 hover:bg-zinc-200'
                : 'bg-zinc-900 text-white hover:bg-zinc-800'
          }`}
        >
          {isBlocked ? (
            <>
              <Lock className="h-3.5 w-3.5" />
              修复隐患后解锁
            </>
          ) : completed ? (
            <>
              <Undo2 className="h-3.5 w-3.5" />
              已办结（点此撤回）
            </>
          ) : (
            <>
              <Check className="h-3.5 w-3.5" />
              复制回执并标记办结
            </>
          )}
        </button>
      </div>
    </div>
  );
}
