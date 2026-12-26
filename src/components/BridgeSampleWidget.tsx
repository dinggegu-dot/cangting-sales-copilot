import { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertOctagon,
  ArrowUpRight,
  Check,
  Film,
  Lock,
  Play,
  Printer,
  SlidersHorizontal,
  Undo2,
  X,
} from 'lucide-react';
import { BRIDGE_P07_SAMPLE_ROWS } from '../data/sceneB';
import type {
  BridgeSampleConfig,
  EvidenceRef,
  GuardrailRuleResult,
} from '../types/copilot';
import { SlidingTabButton, SmoothExpand, SpringMorphContent } from '../ui/MotionPrimitives';
import { EASE_ACCORDION, SPRING_PILL, smoothScrollToElement } from '../ui/motionTokens';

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
  const [activeFrameIdx, setActiveFrameIdx] = useState<number | null>(0);
  const framePreviewRef = useRef<HTMLDivElement | null>(null);

  const failures = guardrails.filter((r) => !r.passed);
  const isBlocked = failures.length > 0;
  const isClipped = config.orientationMode === 'portrait_clipped';
  const activeRow = activeFrameIdx !== null ? BRIDGE_P07_SAMPLE_ROWS[activeFrameIdx] : null;
  const statusLabel = isBlocked ? `拦截 ${failures.length} 处隐患` : '7列横版完整 · 白牌合规';

  return (
    <div className="space-y-4">
      {/* 标题与状态点 */}
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-zinc-100 pb-3">
        <div>
          <span className="text-[11px] font-medium text-zinc-500">
            一页交付物画布 · 发贺旭转交袁工周二例会（解决许工打印缺最右列急活）
          </span>
          <h3 className="mt-0.5 text-base font-semibold text-zinc-900">
            《望桐桥巡查影像索引（P07 样例）》A4 横版 PDF & 视频跳帧预览
          </h3>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition-colors duration-200 ${
            isBlocked ? 'bg-rose-100/80 text-rose-900' : 'bg-zinc-100 text-zinc-800'
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full transition-colors ${
              isBlocked ? 'bg-rose-500' : 'bg-emerald-500'
            }`}
          />
          <SpringMorphContent stateKey={statusLabel}>{statusLabel}</SpringMorphContent>
        </span>
      </div>

      {/* 版式与白牌红线实验控制栏（共享滑块 Sliding Pill） */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-zinc-100/90 p-1.5">
        <div className="flex flex-wrap items-center gap-1">
          <SlidingTabButton
            active={!isClipped}
            onClick={() => onChangeConfig({ ...config, orientationMode: 'landscape_fixed' })}
            layoutGroupId="bridge-orient-pill"
            variant="white"
          >
            A4 横版自适应（7列完整）
          </SlidingTabButton>
          <SlidingTabButton
            active={isClipped}
            onClick={() => onChangeConfig({ ...config, orientationMode: 'portrait_clipped' })}
            layoutGroupId="bridge-orient-pill"
            variant="danger"
          >
            对比原故障：A4 竖版（裁第7列）
          </SlidingTabButton>
        </div>

        <button
          type="button"
          aria-expanded={showLabControls}
          onClick={() => setShowLabControls((v) => !v)}
          className={`tactile-btn inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium ${
            showLabControls
              ? 'bg-zinc-900 text-white shadow-sm'
              : 'text-zinc-600 hover:bg-white hover:text-zinc-950'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          {showLabControls ? '收起红线开关' : '测试白牌/盖章红线'}
        </button>
      </div>

      <SmoothExpand show={showLabControls} className="!mt-0">
        <div className="pt-2.5">
          <div className="flex flex-wrap gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-xs">
            <button
              type="button"
              aria-pressed={config.hideCompanyLogo}
              onClick={() =>
                onChangeConfig({ ...config, hideCompanyLogo: !config.hideCompanyLogo })
              }
              className={`tactile-btn inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-medium ${
                config.hideCompanyLogo
                  ? 'border-zinc-900 bg-zinc-900 text-white shadow-sm'
                  : 'border-rose-300 bg-rose-50 text-rose-800'
              }`}
            >
              <Check
                className={`h-3 w-3 transition-opacity ${
                  config.hideCompanyLogo ? 'opacity-100' : 'opacity-30'
                }`}
              />
              隐藏沧汀署名（白牌）
            </button>

            <button
              type="button"
              aria-pressed={config.showSampleWatermark}
              onClick={() =>
                onChangeConfig({ ...config, showSampleWatermark: !config.showSampleWatermark })
              }
              className={`tactile-btn inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-medium ${
                config.showSampleWatermark
                  ? 'border-zinc-900 bg-zinc-900 text-white shadow-sm'
                  : 'border-amber-300 bg-amber-50 text-amber-900'
              }`}
            >
              <Check
                className={`h-3 w-3 transition-opacity ${
                  config.showSampleWatermark ? 'opacity-100' : 'opacity-30'
                }`}
              />
              打“样例”水印防误判进场
            </button>

            <button
              type="button"
              aria-pressed={config.includeDefectGradeConclusion}
              onClick={() =>
                onChangeConfig({
                  ...config,
                  includeDefectGradeConclusion: !config.includeDefectGradeConclusion,
                })
              }
              className={`tactile-btn inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-medium ${
                config.includeDefectGradeConclusion
                  ? 'border-rose-600 bg-rose-600 text-white shadow-sm'
                  : 'border-zinc-300 bg-white text-rose-700 hover:border-rose-300 hover:bg-rose-50/40'
              }`}
            >
              试踩雷：混写“Ⅲ类病害结论”
            </button>
          </div>
        </div>
      </SmoothExpand>

      <AnimatePresence initial={false}>
        {failures.map((f) => (
          <motion.div
            key={f.ruleId}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={EASE_ACCORDION}
            className="!mt-0 overflow-hidden"
          >
            <div className="pt-2">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50/75 px-3 py-2 text-xs text-rose-950">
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
                  className="group/ev inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-rose-800 underline hover:bg-rose-100/70"
                >
                  {f.evidence.label}
                  <ArrowUpRight className="h-3 w-3 transition-transform duration-150 group-hover/ev:translate-x-0.5 group-hover/ev:-translate-y-0.5" />
                </button>
              </div>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>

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
                对应《最终确认版二》第 17 页（已校准平面图上下游印反 · 点击「视频时间点」可秒级跳帧核对桥墩）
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

          <div className="scroll-x-pane overflow-x-auto">
            <table className="w-full min-w-[580px] border-collapse text-left text-[11px]">
              <thead>
                <tr className="bg-zinc-50 text-zinc-700">
                  <th className="border border-zinc-200 px-2 py-1.5 font-semibold">桥名</th>
                  <th className="border border-zinc-200 px-2 py-1.5 font-semibold">桥墩编号</th>
                  <th className="border border-zinc-200 px-2 py-1.5 font-semibold">朝向</th>
                  <th className="border border-zinc-200 px-2 py-1.5 font-semibold">拍摄时间</th>
                  <th className="border border-zinc-200 px-2 py-1.5 font-semibold">原始文件名</th>
                  <th className="border border-zinc-200 px-2 py-1.5 font-semibold">
                    视频时间点（点此跳帧）
                  </th>
                  <th
                    className={`border px-2 py-1.5 font-semibold transition-all duration-200 ${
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
                {BRIDGE_P07_SAMPLE_ROWS.map((row, idx) => {
                  const isSelectedFrame = activeFrameIdx === idx;
                  return (
                    <tr
                      key={idx}
                      className={`transition-colors duration-150 ${
                        isSelectedFrame
                          ? 'bg-sky-50/75 text-zinc-950'
                          : 'text-zinc-800 hover:bg-zinc-50/90'
                      }`}
                    >
                      <td className="border border-zinc-200 px-2 py-1.5 font-medium">
                        {row.bridgeName}
                      </td>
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
                      <td className="border border-zinc-200 px-2 py-1.5">
                        <button
                          type="button"
                          aria-pressed={isSelectedFrame}
                          onClick={() => {
                            setActiveFrameIdx(idx);
                            window.setTimeout(() => {
                              smoothScrollToElement(framePreviewRef.current, {
                                mode: 'comfortable',
                                bottomMargin: 36,
                              });
                            }, 45);
                          }}
                          className={`no-tactile group/ts relative inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[10.5px] font-semibold transition-colors ${
                            isSelectedFrame
                              ? 'text-white'
                              : 'bg-zinc-100 text-zinc-900 hover:bg-zinc-200/85'
                          }`}
                        >
                          {isSelectedFrame && (
                            <motion.span
                              layoutId="bridge-ts-active-pill"
                              layoutDependency={activeFrameIdx}
                              transition={SPRING_PILL}
                              className="absolute inset-0 rounded-md bg-zinc-900 shadow-sm"
                            />
                          )}
                          <span className="relative z-10 inline-flex items-center gap-1 transition-transform duration-100 group-active/ts:scale-[0.96]">
                            <Play className="h-2.5 w-2.5 fill-current" />
                            {row.videoTimestamp}
                            {isSelectedFrame && (
                              <span className="ml-0.5 font-sans text-[9.5px] text-emerald-300">
                                定位中
                              </span>
                            )}
                          </span>
                        </button>
                      </td>
                      <td
                        className={`border px-2 py-1.5 transition-all duration-200 ${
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
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* 袁工痛点闭环：点索引时间码秒级丝滑跳到对应桥墩视频帧 */}
          <SmoothExpand show={Boolean(activeRow)}>
            {activeRow && (
              <div
                ref={framePreviewRef}
                className="mt-3 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-zinc-100"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-2 text-[11px]">
                  <div className="flex items-center gap-1.5 font-mono">
                    <Film className="h-3.5 w-3.5 text-emerald-400" />
                    <span className="font-semibold text-white">
                      视频秒级回跳定位 · {activeRow.rawFileName}
                    </span>
                    <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] text-emerald-300">
                      @ {activeRow.videoTimestamp}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFrameIdx(null)}
                    className="tactile-btn inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10.5px] text-zinc-400 hover:bg-zinc-800 hover:text-white"
                  >
                    收起帧画面
                    <X className="h-3 w-3" />
                  </button>
                </div>

                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={activeRow.videoTimestamp}
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -5 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    className="mt-2.5 grid gap-3 sm:grid-cols-[190px_1fr]"
                  >
                    <div className="relative overflow-hidden rounded-lg border border-zinc-800 bg-gradient-to-b from-cyan-950 via-slate-900 to-zinc-950 p-2.5">
                      <svg
                        viewBox="0 0 200 110"
                        className="h-24 w-full"
                        role="img"
                        aria-label="水下桥墩视频定位帧示意"
                      >
                        <defs>
                          <pattern
                            id="sonarGrid"
                            width="20"
                            height="20"
                            patternUnits="userSpaceOnUse"
                          >
                            <path
                              d="M 20 0 L 0 0 0 20"
                              fill="none"
                              stroke="rgba(56,189,248,0.14)"
                              strokeWidth="0.8"
                            />
                          </pattern>
                        </defs>
                        <rect width="200" height="110" fill="url(#sonarGrid)" />
                        <rect
                          x="64"
                          y="10"
                          width="72"
                          height="20"
                          rx="2"
                          fill="rgba(148,163,184,0.32)"
                          stroke="rgba(226,232,240,0.65)"
                          strokeWidth="1.2"
                        />
                        <rect
                          x="76"
                          y="30"
                          width="48"
                          height="72"
                          fill="rgba(100,116,139,0.35)"
                          stroke="rgba(56,189,248,0.75)"
                          strokeWidth="1.2"
                        />
                        <rect
                          x="82"
                          y="54"
                          width="34"
                          height="18"
                          rx="2"
                          fill="none"
                          stroke="#34d399"
                          strokeWidth="1.4"
                          strokeDasharray="3 2"
                        />
                        <line
                          x1="100"
                          y1="45"
                          x2="100"
                          y2="80"
                          stroke="rgba(52,211,153,0.4)"
                          strokeWidth="0.8"
                        />
                        <text x="8" y="16" fill="#7dd3fc" fontSize="9" fontFamily="monospace">
                          PIER: {activeRow.pierNo}
                        </text>
                        <text x="8" y="102" fill="#a7f3d0" fontSize="8.5" fontFamily="monospace">
                          TC {activeRow.videoTimestamp}
                        </text>
                      </svg>
                    </div>

                    <div className="flex flex-col justify-between text-xs">
                      <div className="space-y-1">
                        <p className="font-semibold text-white">
                          点位锚定：{activeRow.bridgeName} · {activeRow.pierNo}（
                          {activeRow.orientation}）
                        </p>
                        <p className="text-[11px] leading-relaxed text-zinc-300">
                          客观观测记录：
                          {config.includeDefectGradeConclusion
                            ? '⚠️ 违规混入病害评定结论'
                            : activeRow.fieldNote}
                        </p>
                      </div>
                      <p className="mt-2 rounded-lg bg-zinc-900/90 px-2.5 py-1.5 text-[10.5px] text-zinc-400">
                        对应袁工要求 & 林可便签（“点目录直跳视频那几秒”）：平面图第 17 页上下游翻转已校准，彻底杜绝去年 P07 / P08 照片混淆。
                      </p>
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>
            )}
          </SmoothExpand>
        </div>
      </div>

      {/* 随附回执话术预览 */}
      <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3 text-xs leading-relaxed text-zinc-700">
        <span className="mb-1 block text-[11px] font-semibold text-zinc-400">
          随 PDF 发贺旭微信回执：
        </span>
        <p className="whitespace-pre-wrap">{coverNote}</p>
      </div>

      {/* 双动作栏：真打印导出 A4 横版 PDF + 复制回执办结 */}
      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
        <button
          type="button"
          disabled={isBlocked}
          onClick={onTriggerPrintPdf}
          className="tactile-btn inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-800 shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:border-zinc-400 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Printer className="h-3.5 w-3.5" />
          导出 / 打印 A4 横版 PDF
        </button>

        <button
          type="button"
          disabled={isBlocked}
          onClick={() => onToggleComplete(coverNote)}
          className={`tactile-btn inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold ${
            isBlocked
              ? 'cursor-not-allowed bg-zinc-100 text-zinc-400'
              : completed
                ? 'border border-zinc-300 bg-zinc-100 text-zinc-800 hover:bg-zinc-200'
                : 'bg-zinc-950 text-white shadow-sm hover:bg-zinc-800 hover:shadow-md'
          }`}
        >
          <SpringMorphContent
            stateKey={isBlocked ? 'blocked' : completed ? 'completed' : 'ready'}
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
          </SpringMorphContent>
        </button>
      </div>
    </div>
  );
}
