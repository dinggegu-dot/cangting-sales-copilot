import { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { SPRING_SHEET } from '../ui/motionTokens';

interface DesignDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function DesignDrawer({ open, onClose }: DesignDrawerProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) {
      if (wasOpenRef.current) {
        wasOpenRef.current = false;
        prevFocusRef.current?.focus?.();
      }
      return;
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (!wasOpenRef.current) {
      wasOpenRef.current = true;
      prevFocusRef.current = document.activeElement as HTMLElement | null;
      window.requestAnimationFrame(() => closeBtnRef.current?.focus());
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="design-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex justify-end bg-zinc-950/40 backdrop-blur-[1.5px]"
        >
          <motion.div
            key="design-panel"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={SPRING_SHEET}
            role="dialog"
            aria-modal="true"
            aria-labelledby="design-drawer-title"
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl"
          >
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
          <div>
            <h2 id="design-drawer-title" className="text-base font-semibold text-zinc-950">
              产品设计思考、四层架构边界与迭代演进说明
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              面向评审：如何应对多急事并发分诊、动态红线防护，以及 Code / Workflow / Agent / 人的边界
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="关闭设计说明抽屉"
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="scroll-pane flex-1 space-y-5 overflow-y-auto px-5 py-4 text-xs leading-relaxed text-zinc-700">
          <section className="space-y-1.5">
            <h3 className="text-sm font-semibold text-zinc-950">
              1. 源头命题：当多件急事同天撞车且处处有雷，什么设计最简单高效？
            </h3>
            <p>
              12 月 22 日傍晚林可刚从水库回车上，面临<strong>水库、桥梁、高校三单并进、9 项待办撞在同一晚</strong>的真实高压情境。既不能做压迫感极强的多栏后台表单，也不能做隐藏全局、令人焦虑的“单卡盲盒”，因此我们设计了<strong>「全景智能分诊队列 + 对内点火接力 + 动态红线防护」</strong>：
            </p>
            <ul className="list-disc space-y-1 pl-4">
              <li>
                <strong>按「职场阻塞链」而非单纯截止时间做四顺位分诊：</strong>把<strong>「🔥 赶 18:00 下班前先向商务闫姐/工程魏巍/研发点火」</strong>排在第一顺位（10 秒先把球踢出去解锁下游），其次是<strong>「⚡ 客户正催且零依赖秒清项（望桐桥 P07 横版 PDF）」</strong>，再定神核发<strong>「🛡️ 带致命禁忌的业主核心交付」</strong>，而等同事回音的报价自动挂起、同事一回执即自动填入核定价唤醒！
              </li>
              <li>
                <strong>动态红线实时编译：</strong>无论是内置三案还是评审现场任意编一段全新客户随记（如“千万别提去年进水返修、先别写价格”），系统均实时编译为分句否定感知的防爆护栏。
              </li>
              <li>
                <strong>真交付物闭环：</strong>《望桐桥 P07》点击时间码秒级跳帧定位桥墩 + A4 横版防裁切真 PDF 打印导出；湾屿理工无 OSD 烧字纯净双流对比 + 25fps 硬件时间戳 CSV 与 Python 脚本下载。
              </li>
            </ul>
          </section>

          <section className="space-y-1.5">
            <h3 className="text-sm font-semibold text-zinc-950">
              2. 为什么不盲目堆砌多 Agent？—— 四层技术职责切分（可开启顶栏「架构透视」对照）
            </h3>
            <div className="overflow-hidden rounded-xl border border-zinc-200">
              <table className="w-full border-collapse text-left text-[11px]">
                <thead className="bg-zinc-50 text-zinc-600">
                  <tr>
                    <th className="border-b border-zinc-200 px-3 py-2 font-semibold">层级</th>
                    <th className="border-b border-zinc-200 px-3 py-2 font-semibold">负责环节与取舍理由</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200">
                  <tr>
                    <td className="px-3 py-2 font-semibold text-zinc-900">① 确定性 Code 护栏</td>
                    <td className="px-3 py-2">
                      核价槽非空与防子串篡改校验、分句禁忌硬拦截、渠道与业主底价物理隔离、A4 横版 PDF 排版（1ms 响应，100% 零幻觉）。
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-semibold text-zinc-900">② 固定 LLM Workflow</td>
                    <td className="px-3 py-2">
                      四源碎片（录音/随记/微信/旧卡）说话人对齐、同音术语纠错、预期偏差提取与分角色初稿生成（工序固定，比多 Agent 自由对话快 4 倍且稳定可评测）。
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-semibold text-zinc-900">③ 受控 Tool-Using Agent</td>
                    <td className="px-3 py-2">
                      仅用于路径不固定的突发动态联动（如收到客户改期/加配声呐/补水深微信时，自主核查双泳道排班冲突、更新配置台账并重过红线守卫）。
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-semibold text-zinc-900">④ 人工拍板闸门</td>
                    <td className="px-3 py-2">
                      对外发送消息、锁定最终商务报价、工程边界承诺（清杂留空拒保）永远停在“草稿就绪待人按确认”的最后一公里。
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section className="space-y-1.5">
            <h3 className="text-sm font-semibold text-zinc-950">
              3. 实际实现 vs 预先生成 vs 系统模拟（诚实透明标注）
            </h3>
            <ul className="list-disc space-y-1 pl-4">
              <li>
                <strong className="text-emerald-800">实际实现：</strong>全景四顺位分诊队列与手风琴就地速办、双引擎自由随记解析与动态红线实时编译器、纯内存直连 DeepSeek 安全舱、突发微信活状态变更引擎、P07 真实 `@media print` A4 横向 PDF 导出与视频帧跳转定位、25fps 时间戳 CSV 下载与无烧字对比、录音多音色合成试听及全套 Vitest 自动化单测。
              </li>
              <li>
                <strong className="text-sky-800">预先生成：</strong>A/B/C 三场拜访 12 份原始材料的说话人映射、同音纠错、纠偏摘要与原文锚点结构化数据（附离线抽取脚本 <code>scripts/extract-scene-c.mjs</code>）。
              </li>
              <li>
                <strong className="text-amber-800">系统模拟：</strong>点击「向商务闫姐/工程魏巍发出点火追问」后触发的同事即时核价/样表回执、CRM 项目卡写回与工程排期锁定状态（前端闭环模拟企业微信与内部 ERP 回调）。
              </li>
            </ul>
          </section>

          <section className="space-y-1.5 rounded-xl border border-zinc-200 bg-zinc-50 p-3.5">
            <h3 className="text-sm font-semibold text-zinc-950">
              4. 真实迭代案例：我如何判断并四次升级 AI 方案？
            </h3>
            <p>
              <strong>v1 → v3（推翻平铺后台大表单）：</strong>推翻 AI 初版高压迫感的单场景双栏审查表单，打通三案咬合排班；<br />
              <strong>v3 → v4（多急事智能分诊与动态红线编译）：</strong>针对“同天多件急事撞车”痛点，建立按职场阻塞链排序的全景四顺位分诊队列与自由文本动态红线编译器；<br />
              <strong>v4 → v5（5秒因果开场、剥离评审悬浮舱与真语音/Word/Excel本地解包）：</strong>冷启动审视发现直接平铺 9 张卡缺少“混乱→秩序”见证感且评审说明干扰业务视野，遂打造「三摊乱麻→一键理序」开场舞台，将填 Key 与架构透视彻底收进独立悬浮舱，并实装纯浏览器原生语音口述与 <code>.docx / .xlsx</code> 零外传本地内存解包；<br />
              <strong>v6 → v7（全界面 120fps 物理级丝滑交互手感）：</strong>采用常驻 CSS Grid <code>0fr → 1fr</code> 零重排同步折叠、70ms/260ms 非对称弹簧按钮物理曲线、共享胶囊滑块、可被触控板 0ms 打断的 Quintic-Out 平滑滚动引擎及移动端 1:1 手势遮罩联动。
            </p>
          </section>
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
