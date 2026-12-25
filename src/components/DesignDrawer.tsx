import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

interface DesignDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function DesignDrawer({ open, onClose }: DesignDrawerProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeBtnRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
      prevFocus?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/35 backdrop-blur-[1px]"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="design-drawer-title"
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 id="design-drawer-title" className="text-base font-semibold text-slate-900">
              产品设计思考与 AI 实现边界说明
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              面向评审：为什么采用“甩材料给秘书自动代办”形态、三案排班如何打通、三层实现边界
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="关闭设计说明抽屉"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4 text-xs leading-relaxed text-slate-700">
          <section className="space-y-1.5">
            <h3 className="text-sm font-semibold text-slate-900">
              1. 以人为本的交互源头：销售要的是“把乱麻甩给助手办妥”，而不是填后台大表单
            </h3>
            <p>
              林可刚出客户现场坐在车上时，最自然的习惯是在手机/电脑即时通讯窗里<strong>把刚录的语音包、随手记和转发微信一股脑丢给 AI 秘书「小汐」</strong>，让小汐把脏活全干完，只把最关键的商业确认点递到面前：
            </p>
            <ul className="list-disc space-y-1 pl-4">
              <li>
                <strong>三案统合 + 排班防撞车：</strong>打通湾屿理工（A）、北洄河桥梁（B）、砚湖水库（C），自动提取“周四水库短会免跑”“周五水池有课先验数据不发车”“锁 12/28 水池借测样机”与跨单串台急活（贺旭在砚湖微信催的望桐桥 P07 第 7 列打印裁切修复）。
              </li>
              <li>
                <strong>静默防踩雷护栏：</strong>平时只显示克制安心的绿盾标签，办结后自动折叠为单行回执；仅在误输敏感词或点开试踩雷时才展开客户原话阻断（如禁发公司介绍、白牌去 Logo、禁写病害评定结论、拆单避开 48 万单一来源、禁发加密附件）。
              </li>
              <li>
                <strong>手机与电脑原生双端体感：</strong>手机端采用单手快捷托盘 + iOS 风格半屏原文抽屉（看完下滑即关，绝不丢聊天滚动位）；电脑端采用左导航 + 呼吸感对话流 + 右侧伴随档案窗。
              </li>
            </ul>
          </section>

          <section className="space-y-1.5">
            <h3 className="text-sm font-semibold text-slate-900">2. 实际实现 vs 预先生成 vs 系统模拟</h3>
            <div className="overflow-hidden rounded-xl border border-slate-200">
              <table className="w-full border-collapse text-left text-[11px]">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="border-b border-slate-200 px-3 py-2 font-semibold">分类</th>
                    <th className="border-b border-slate-200 px-3 py-2 font-semibold">本原型对应模块</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  <tr>
                    <td className="px-3 py-2.5 font-semibold text-emerald-800">实际实现</td>
                    <td className="px-3 py-2.5">
                      ① <strong>极简对话流 + 动态焦点画布（Artifact Canvas）</strong>：同一时刻仅聚焦单件交付物，兼顾桌面分栏与手机原生半屏 Sheet；<br />
                      ② <strong>活的状态变更引擎（Live Mutation）</strong>：往聊天框喂入最新突发微信或输入“提醒我周四…”，实时改写双泳道排班周历、消除水深风险标并更新报价单；<br />
                      ③ <strong>真交付物导出</strong>：《望桐桥 P07》7 列 `@media print` 真实 A4 横版白牌 PDF 打印导出 + 湾屿理工 25fps 时间戳 CSV 样数据下载与 Python 脚本；<br />
                      ④ <strong>录音打点进度条与原生多音色语音试听</strong> + 覆盖三案的<strong>分句语义禁忌红线引擎与商务核价门禁</strong> + 可选 BYOK 实时大模型接口。
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2.5 font-semibold text-sky-800">预先生成</td>
                    <td className="px-3 py-2.5">
                      A/B/C 三场拜访共 12 份原始材料的说话人身份映射、同音术语纠错（派森/罗斯兔、王桐桥、拦屋山）、排班时间轴及原文证据锚点结构化数据（仓库附真实抽取 Prompt、Schema 与裸文本离线抽取脚本 <code>scripts/extract-scene-c.mjs</code>）。
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2.5 font-semibold text-amber-800">系统模拟</td>
                    <td className="px-3 py-2.5">
                      向商务闫姐快捷填入核定单价、向工程组登记样机借测排班、写回沧汀 CRM 系统及导出 PDF 的外部系统回执状态。
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section className="space-y-1.5 rounded-xl border border-sky-200 bg-sky-50/60 p-3.5">
            <h3 className="text-sm font-semibold text-sky-950">
              3. 具体案例：如何判断并改进 AI 给出的方案？
            </h3>
            <p className="text-sky-950/90">
              <strong>第一重改进（交互形态从“堆砌表单”改为“甩包代办”）：</strong>初版方案曾将四源分析、策略卡和红线校验平铺成单页后台大表单，造成极高的阅读压迫感且手机端难以单手操作。复盘销售真实动线后，我们推翻表单形态，改为“把现场碎片包甩给 AI 秘书 → 自动排班纠偏并递上已排雷的待发卡 → 办结即折叠”的即时通讯体验。
            </p>
            <p className="text-sky-950/90">
              <strong>第二重改进（职责红线拒绝 AI 瞎编报价）：</strong>通用大模型面对代理催要“大概的数”时，默认会按原卡 16 万/6.8 万自动编造具体报价数字。对照沧汀核价规范（单趟出勤与差旅须找商务闫姐核定，工具边界须研发评估），我们禁止 AI 编造任何未核定金额，强制留出<strong>「商务核价必填槽」</strong>并以数值词边界正则校验，把脏活留给 AI，把定价权还给人。
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
