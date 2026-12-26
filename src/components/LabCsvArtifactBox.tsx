import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Copy, Download, Eye, FileCode2 } from 'lucide-react';
import {
  LAB_PYTHON_VERIFY_SNIPPET,
  LAB_TIMESTAMP_CSV_CONTENT,
  LAB_TIMESTAMP_CSV_FILENAME,
} from '../engine/liveMutationEngine';
import { SlidingTabButton, SpringMorphContent } from '../ui/MotionPrimitives';

interface LabCsvArtifactBoxProps {
  onToast: (msg: string) => void;
}

export function LabCsvArtifactBox({ onToast }: LabCsvArtifactBoxProps) {
  const [feedMode, setFeedMode] = useState<'clean_dual' | 'osd_blocked'>('clean_dual');
  const [csvDownloaded, setCsvDownloaded] = useState(false);
  const [pythonCopied, setPythonCopied] = useState(false);
  const csvTimerRef = useRef<number | null>(null);
  const pyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (csvTimerRef.current !== null) window.clearTimeout(csvTimerRef.current);
      if (pyTimerRef.current !== null) window.clearTimeout(pyTimerRef.current);
    };
  }, []);

  const handleDownloadCsv = () => {
    const blob = new Blob([LAB_TIMESTAMP_CSV_CONTENT], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = LAB_TIMESTAMP_CSV_FILENAME;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setCsvDownloaded(true);
    if (csvTimerRef.current !== null) window.clearTimeout(csvTimerRef.current);
    csvTimerRef.current = window.setTimeout(() => setCsvDownloaded(false), 1800);
    onToast(`已下载样数据文件 ${LAB_TIMESTAMP_CSV_FILENAME}`);
  };

  const handleCopyPython = async () => {
    try {
      await navigator.clipboard.writeText(LAB_PYTHON_VERIFY_SNIPPET);
      setPythonCopied(true);
      if (pyTimerRef.current !== null) window.clearTimeout(pyTimerRef.current);
      pyTimerRef.current = window.setTimeout(() => setPythonCopied(false), 1800);
      onToast('已复制 Python 逐帧时间戳对齐读取示例脚本');
    } catch {
      onToast('当前环境限制自动写剪贴板，可手动选中代码块复制');
    }
  };

  return (
    <div className="space-y-3 rounded-2xl border border-zinc-200 bg-zinc-50/70 p-3.5">
      {/* 直观解答林可便签“嫌时间和深度挡住画面，如何优化？数据要跟画面对得上” */}
      <div className="rounded-xl border border-zinc-200 bg-white p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-900">
            <Eye className="h-3.5 w-3.5 text-zinc-600" />
            技术方案直观对照：为什么采用「无 OSD 纯净流 + 独立帧时间戳表」？
          </span>
          <div className="inline-flex rounded-lg bg-zinc-100 p-0.5 text-[11px]">
            <SlidingTabButton
              active={feedMode === 'clean_dual'}
              onClick={() => setFeedMode('clean_dual')}
              layoutGroupId="lab-feed-pill"
              variant="white"
              className="!px-2 !py-1 !text-[11px]"
            >
              沧汀纯净双流（推荐）
            </SlidingTabButton>
            <SlidingTabButton
              active={feedMode === 'osd_blocked'}
              onClick={() => setFeedMode('osd_blocked')}
              layoutGroupId="lab-feed-pill"
              variant="danger"
              className="!px-2 !py-1 !text-[11px]"
            >
              原痛点：烧字挡标定板
            </SlidingTabButton>
          </div>
        </div>

        <div className="mt-2.5 grid gap-2.5 sm:grid-cols-[185px_1fr]">
          <div className="relative overflow-hidden rounded-lg border border-zinc-800 bg-slate-950 p-2">
            <svg
              viewBox="0 0 200 104"
              className="h-24 w-full"
              role="img"
              aria-label="水池标定板画面对比"
            >
              <rect width="200" height="104" fill="#082f49" />
              {/* 水池瓷砖参考线 */}
              <line
                x1="0"
                y1="35"
                x2="200"
                y2="35"
                stroke="rgba(125,211,252,0.15)"
                strokeWidth="1"
              />
              <line
                x1="0"
                y1="70"
                x2="200"
                y2="70"
                stroke="rgba(125,211,252,0.15)"
                strokeWidth="1"
              />
              {/* 水下视觉标定棋盘格（位于画面中右下区域） */}
              <g transform="translate(88,36)">
                <rect
                  x="0"
                  y="0"
                  width="84"
                  height="54"
                  fill="#f8fafc"
                  stroke="#38bdf8"
                  strokeWidth="1.5"
                />
                <rect x="6" y="6" width="18" height="14" fill="#0f172a" />
                <rect x="42" y="6" width="18" height="14" fill="#0f172a" />
                <rect x="24" y="20" width="18" height="14" fill="#0f172a" />
                <rect x="60" y="20" width="18" height="14" fill="#0f172a" />
                <rect x="6" y="34" width="18" height="14" fill="#0f172a" />
                <rect x="42" y="34" width="18" height="14" fill="#0f172a" />
                {/* 角点特征提取绿点 */}
                {feedMode === 'clean_dual' && (
                  <>
                    <circle cx="24" cy="20" r="2.3" fill="#10b981" />
                    <circle cx="42" cy="20" r="2.3" fill="#10b981" />
                    <circle cx="60" cy="34" r="2.3" fill="#10b981" />
                    <circle cx="42" cy="34" r="2.3" fill="#10b981" />
                  </>
                )}
              </g>

              {feedMode === 'osd_blocked' ? (
                <g>
                  <rect
                    x="68"
                    y="68"
                    width="128"
                    height="30"
                    rx="3"
                    fill="rgba(0,0,0,0.78)"
                    stroke="#f43f5e"
                    strokeWidth="1.2"
                  />
                  <text
                    x="73"
                    y="81"
                    fill="#ffffff"
                    fontSize="8.5"
                    fontFamily="monospace"
                    fontWeight="bold"
                  >
                    2026-12-16 14:07:20
                  </text>
                  <text x="73" y="93" fill="#fda4af" fontSize="8.5" fontFamily="monospace">
                    DEPTH: 1.43m (遮挡角点!)
                  </text>
                </g>
              ) : (
                <text x="8" y="16" fill="#6ee7b7" fontSize="8.5" fontFamily="monospace">
                  RAW 25fps · Frame #10040
                </text>
              )}
            </svg>
          </div>

          <div className="flex flex-col justify-center text-xs leading-relaxed text-zinc-700">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={feedMode}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              >
                {feedMode === 'clean_dual' ? (
                  <p>
                    <strong className="text-zinc-900">画面零遮挡 + 微秒时间戳精确对齐：</strong>
                    关闭视频流 OSD 字符叠加，保留完整水池放板特征供算法训练；每一帧（如{' '}
                    <code className="rounded bg-zinc-100 px-1 font-mono text-[11px]">
                      frame_seq=10040
                    </code>
                    ）通过下方独立 CSV 的硬件曝光时刻{' '}
                    <code className="rounded bg-zinc-100 px-1 font-mono text-[11px]">
                      1765865240120000 us
                    </code>{' '}
                    与唐沐的惯导（IMU）及水听器精准同步。
                  </p>
                ) : (
                  <p className="text-rose-900">
                    <strong>唐沐 01:22 原话痛点复现：</strong>“我要这个钟，但不是要印在画上！” 传统固件把时钟和深度直接烧进右下角像素，会遮挡水下标定板角点并污染视觉训练集。
                  </p>
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900">
          <FileCode2 className="h-4 w-4 text-zinc-600" />
          随信实附：25fps 硬件采集端逐帧时间戳样数据 & Python 验证脚本
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleDownloadCsv}
            className={`tactile-btn inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold shadow-sm ${
              csvDownloaded
                ? 'bg-emerald-600 text-white'
                : 'bg-zinc-900 text-white hover:bg-zinc-800'
            }`}
          >
            <SpringMorphContent stateKey={csvDownloaded ? 'done' : 'idle'}>
              {csvDownloaded ? (
                <>
                  <Check className="h-3 w-3 stroke-[2.5]" />
                  已下载样表
                </>
              ) : (
                <>
                  <Download className="h-3 w-3" />
                  下载 CSV 样数据
                </>
              )}
            </SpringMorphContent>
          </button>

          <button
            type="button"
            onClick={() => void handleCopyPython()}
            className={`tactile-btn inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium ${
              pythonCopied
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                : 'border-zinc-300 bg-white text-zinc-700 hover:border-zinc-400 hover:bg-zinc-50'
            }`}
          >
            <SpringMorphContent stateKey={pythonCopied ? 'copied' : 'idle'}>
              {pythonCopied ? (
                <>
                  <Check className="h-3 w-3 stroke-[2.5] text-emerald-700" />
                  已复制脚本
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  复制 Python 脚本
                </>
              )}
            </SpringMorphContent>
          </button>
        </div>
      </div>

      <pre className="scroll-x-pane overflow-x-auto rounded-xl border border-zinc-200 bg-white p-2.5 font-mono text-[11px] leading-relaxed text-zinc-700">
        {LAB_TIMESTAMP_CSV_CONTENT}
      </pre>

      <pre className="scroll-x-pane overflow-x-auto rounded-xl bg-zinc-900 p-3 font-mono text-[11px] leading-relaxed text-zinc-100">
        {LAB_PYTHON_VERIFY_SNIPPET}
      </pre>
    </div>
  );
}
