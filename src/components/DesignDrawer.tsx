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
              面向评审：为什么解决此问题、人机如何分工、哪些是真实实现 / 预先生成 / 模拟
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
            <h3 className="text-sm font-semibold text-slate-900">1. 核心洞察：为什么不做“通用会议纪要 / 聊天框”？</h3>
            <p>
              在复杂硬件 ToB 销售场景（场景 C：砚湖水库）中，销售林可的痛点不是“写一篇长纪要存档”，而是<strong>手头四份材料互相打架且下游多方沟通极易踩雷</strong>：
            </p>
            <ul className="list-disc space-y-1 pl-4">
              <li>
                <strong>CRM 旧账严重失真：</strong>原项目卡听代理贺旭记了“16 万打包走维修框架”，现场业主邱主任从未听过 16 万、否定直接套框架，并要求“检查是检查，清是清”。
              </li>
              <li>
                <strong>硬件越界与漏问风险：</strong>观察级 ROV「汐眼 S2」演示夹矿泉水瓶的小爪无法承诺清理拦污栅下“一床被子大”的不明缠绕物，且现场因口误漏问了真实水深。
              </li>
              <li>
                <strong>多角色信息隔离与禁忌：</strong>对业主禁发公司介绍、禁早提价格、禁索要整套资料室原片；对代理需拆项核价并剥离串进来的“望桐桥 7 号墩调 PDF”跨项目活。
              </li>
            </ul>
          </section>

          <section className="space-y-1.5">
            <h3 className="text-sm font-semibold text-slate-900">2. 实际实现 vs 预先生成 vs 系统模拟（边界透明）</h3>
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
                      ① 四源材料对照器、ASR 说话人还原切换与跨标签页原文证据定位高亮；<br />
                      ② Step 2 三项拍板决策状态机实时驱动下游草稿与 CRM Diff 重组；<br />
                      ③ <strong>客户禁忌红线实时检测引擎</strong>（毫秒级扫描、排除正向免责分句、引用原话阻断锁止）与<strong>商务核价必填槽门禁</strong>；<br />
                      ④ 可选的浏览器端 BYOK（自带 API Key）真实大模型草稿改写调用。
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2.5 font-semibold text-sky-800">预先生成</td>
                    <td className="px-3 py-2.5">
                      场景 C 四源材料的说话人身份映射、同音词纠错（拦屋山→拦污栅）、四源冲突卡片及证据锚点结构化数据（仓库内置真实抽取 Prompt、Schema 及离线脚本 <code>scripts/extract-scene-c.mjs</code>，线上预载保障 0 等待与零密钥泄露）。
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2.5 font-semibold text-amber-800">系统模拟</td>
                    <td className="px-3 py-2.5">
                      「模拟向商务闫姐核价填入 4.8 万」快捷按钮、「写回沧汀 CRM 系统」及「跨项目归档至 CT-26110」的外部系统回执状态（前端本地闭环演示，未连接真实企业 CRM 或微信后台）。
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section className="space-y-1.5 rounded-xl border border-sky-200 bg-sky-50/60 p-3.5">
            <h3 className="text-sm font-semibold text-sky-950">
              3. 具体案例：如何判断并纠正 AI 给出的初始方案？
            </h3>
            <p className="text-sky-950/90">
              <strong>问题现象：</strong>当我们最初让大模型根据材料生成周五回复代理贺旭的消息时，AI 看到原卡有“16 万”且贺旭催要“大概的数”，便自动按比例编造了一个具体报价（如“大坝检查报价 5.8 万元”），甚至顺着代理口风把机械爪试抓写进可选包。
            </p>
            <p className="text-sky-950/90">
              <strong>判断与改进：</strong>对照沧汀业务规则（工程统一排期、工具由研发评估，且跨场景线索显示单次服务改价须向商务闫姐核定），AI 凭空编造金额和越界承诺清障在真实 ToB 销售中会酿成严重事故。因此我们推翻了“AI 全自动填价”方案，改为<strong>「AI 负责切割范围边界与拒保话术 + 金额强制留出『商务核价必填槽』锁止发送」</strong>，把确定性的边界交给系统，把商务定价权还给销售与内部核价流程。
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
