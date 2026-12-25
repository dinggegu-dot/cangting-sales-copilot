import { BRIDGE_P07_SAMPLE_ROWS } from '../data/sceneB';
import type { BridgeSampleConfig } from '../types/copilot';

interface PrintOnlyBridgeSheetProps {
  config: BridgeSampleConfig;
}

export function PrintOnlyBridgeSheet({ config }: PrintOnlyBridgeSheetProps) {
  return (
    <div id="print-only-bridge-sheet" aria-hidden="true" className="font-sans text-black">
      <div className="mb-4 flex items-end justify-between border-b-2 border-black pb-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight">
            北洄河跨河桥梁水下巡查影像索引表
            {config.showSampleWatermark && (
              <span className="ml-3 rounded border border-black px-2 py-0.5 text-xs font-semibold">
                样例 · 往期演示素材（非现场实拍）
              </span>
            )}
          </h1>
          <p className="mt-1 text-xs text-zinc-700">
            索引范围：望桐桥 P07 墩 ｜ 方位基准：按《最终确认版二》第 17 页校准上下游后标注 ｜ 存储介质：本地相对路径原片与秒级时间点对应
          </p>
        </div>
        {!config.hideCompanyLogo && (
          <span className="text-xs font-semibold">沧汀水下科技 · 汐眼 S2 巡查组</span>
        )}
      </div>

      <table className="w-full border-collapse text-left text-xs">
        <thead>
          <tr className="bg-zinc-100">
            <th className="border border-zinc-400 px-2.5 py-2 font-bold">桥名</th>
            <th className="border border-zinc-400 px-2.5 py-2 font-bold">桥墩编号</th>
            <th className="border border-zinc-400 px-2.5 py-2 font-bold">朝向</th>
            <th className="border border-zinc-400 px-2.5 py-2 font-bold">拍摄时间</th>
            <th className="border border-zinc-400 px-2.5 py-2 font-bold">原始文件名</th>
            <th className="border border-zinc-400 px-2.5 py-2 font-bold">视频时间点</th>
            <th className="border border-zinc-400 px-2.5 py-2 font-bold">现场备注</th>
          </tr>
        </thead>
        <tbody>
          {BRIDGE_P07_SAMPLE_ROWS.map((row, i) => (
            <tr key={i}>
              <td className="border border-zinc-400 px-2.5 py-2 font-medium">{row.bridgeName}</td>
              <td className="border border-zinc-400 px-2.5 py-2 font-mono font-bold">{row.pierNo}</td>
              <td className="border border-zinc-400 px-2.5 py-2">{row.orientation}</td>
              <td className="border border-zinc-400 px-2.5 py-2 font-mono">{row.captureTime}</td>
              <td className="border border-zinc-400 px-2.5 py-2 font-mono">{row.rawFileName}</td>
              <td className="border border-zinc-400 px-2.5 py-2 font-mono font-semibold">
                {row.videoTimestamp}
              </td>
              <td className="border border-zinc-400 px-2.5 py-2">
                {config.includeDefectGradeConclusion
                  ? '评定结论：桩基局部Ⅲ类病害，建议限期加固签章'
                  : row.fieldNote}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-4 flex justify-between text-[11px] text-zinc-600">
        <span>说明：本表仅作日常水下外观巡查影像定位归档，不含结构检测与病害等级评定结论。</span>
        <span>
          {config.orientationMode === 'landscape_fixed'
            ? '版式：A4 横向自适应（7 列完整防裁切）'
            : '⚠️ 当前版式：A4 竖版（第 7 列存在打印裁切风险）'}
        </span>
      </div>
    </div>
  );
}
