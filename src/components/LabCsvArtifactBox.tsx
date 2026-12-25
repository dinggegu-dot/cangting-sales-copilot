import { Copy, Download, FileCode2 } from 'lucide-react';
import {
  LAB_PYTHON_VERIFY_SNIPPET,
  LAB_TIMESTAMP_CSV_CONTENT,
  LAB_TIMESTAMP_CSV_FILENAME,
} from '../engine/liveMutationEngine';

interface LabCsvArtifactBoxProps {
  onToast: (msg: string) => void;
}

export function LabCsvArtifactBox({ onToast }: LabCsvArtifactBoxProps) {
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
    onToast(`已下载样数据文件 ${LAB_TIMESTAMP_CSV_FILENAME}`);
  };

  const handleCopyPython = async () => {
    try {
      await navigator.clipboard.writeText(LAB_PYTHON_VERIFY_SNIPPET);
      onToast('已复制 Python 逐帧时间戳对齐读取示例脚本');
    } catch {
      onToast('当前环境限制自动写剪贴板，可手动选中代码块复制');
    }
  };

  return (
    <div className="space-y-3 rounded-2xl border border-zinc-200 bg-zinc-50/70 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900">
          <FileCode2 className="h-4 w-4 text-zinc-600" />
          随信实附：25fps 硬件采集端逐帧时间戳样数据 & Python 验证脚本
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-zinc-800"
          >
            <Download className="h-3 w-3" />
            下载 CSV 样数据
          </button>
          <button
            type="button"
            onClick={() => void handleCopyPython()}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100"
          >
            <Copy className="h-3 w-3" />
            复制 Python 脚本
          </button>
        </div>
      </div>

      <pre className="overflow-x-auto rounded-xl border border-zinc-200 bg-white p-2.5 font-mono text-[11px] leading-relaxed text-zinc-700">
        {LAB_TIMESTAMP_CSV_CONTENT}
      </pre>

      <pre className="overflow-x-auto rounded-xl bg-zinc-900 p-3 font-mono text-[11px] leading-relaxed text-zinc-100">
        {LAB_PYTHON_VERIFY_SNIPPET}
      </pre>
    </div>
  );
}
