import { AlertTriangle, Check, Sparkles } from 'lucide-react';
import type {
  CrmAmountStrategy,
  CrossProjectStrategy,
  DecisionState,
  ScopeStrategy,
} from '../types/copilot';

interface DecisionSectionProps {
  decisions: DecisionState;
  onChangeScope: (val: ScopeStrategy) => void;
  onChangeCrmAmount: (val: CrmAmountStrategy) => void;
  onChangeCrossProject: (val: CrossProjectStrategy) => void;
  onConfirmDecisions: () => void;
}

export function DecisionSection({
  decisions,
  onChangeScope,
  onChangeCrmAmount,
  onChangeCrossProject,
  onConfirmDecisions,
}: DecisionSectionProps) {
  return (
    <section aria-labelledby="step2-heading" className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-sky-600 text-xs font-bold text-white">
              2
            </span>
            <h2 id="step2-heading" className="text-base font-semibold text-slate-900">
              林可关键策略拍板（人机分工边界）
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            涉及商务口径、销售预测调整与跨项目工单分流，AI 仅摆出依据与推荐项，由你（林可）拍板后实时驱动下方草稿生成。
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium ${
            decisions.decisionsConfirmed
              ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200'
              : 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200'
          }`}
        >
          {decisions.decisionsConfirmed ? '已确认当前拍板策略' : '可切换对比不同策略后果'}
        </span>
      </div>

      <div className="mt-4 space-y-4">
        {/* 决策 1：报价范围与清杂风控 */}
        <div className="rounded-xl border border-slate-200/90 bg-slate-50/40 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-slate-900">
              拍板 A｜周五回复代理贺旭的范围与风控口径
            </h3>
            <span className="text-[11px] text-slate-500">影响：发贺旭草稿、工具组评估单、CRM 范围</span>
          </div>
          <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => onChangeScope('split_and_hold_clearing')}
              className={`flex flex-col items-start rounded-xl border p-3 text-left transition-all ${
                decisions.scopeStrategy === 'split_and_hold_clearing'
                  ? 'border-sky-500 bg-sky-50/70 ring-1 ring-sky-500'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex w-full items-center justify-between">
                <span className="inline-flex items-center gap-1 rounded-md bg-sky-100 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800">
                  <Sparkles className="h-2.5 w-2.5" />
                  AI 推荐 · 严控边界
                </span>
                {decisions.scopeStrategy === 'split_and_hold_clearing' && (
                  <Check className="h-4 w-4 text-sky-600" />
                )}
              </div>
              <span className="mt-1.5 text-xs font-semibold text-slate-900">
                拆项跟进：单报坝面接缝检查，拦污栅清杂暂空拒保
              </span>
              <span className="mt-1 text-[11px] leading-relaxed text-slate-600">
                契合邱主任“检查归检查、清归清”及贺旭微信松口口径；待查明水深与研发评估后再谈二期清障。
              </span>
            </button>

            <button
              type="button"
              onClick={() => onChangeScope('bundle_tentative')}
              className={`flex flex-col items-start rounded-xl border p-3 text-left transition-all ${
                decisions.scopeStrategy === 'bundle_tentative'
                  ? 'border-rose-400 bg-rose-50/60 ring-1 ring-rose-400'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex w-full items-center justify-between">
                <span className="inline-flex items-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                  迎合代理原意向（高风险对比）
                </span>
                {decisions.scopeStrategy === 'bundle_tentative' && (
                  <AlertTriangle className="h-4 w-4 text-rose-600" />
                )}
              </div>
              <span className="mt-1.5 text-xs font-semibold text-slate-900">
                合并打包：按“坝检 + 顺带用小机械爪试抓清理”统报总价
              </span>
              <span className="mt-1 text-[11px] leading-relaxed text-slate-600">
                试图满足贺旭“打个总的”诉求，但缺真实水深且小爪尺寸严重不足。
              </span>
            </button>
          </div>
          {decisions.scopeStrategy === 'bundle_tentative' && (
            <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>
                <strong>售前风控预警：</strong>已切至打包口径，下方「发代理 · 贺旭」草稿将触发<strong>工程越界锁止拦截</strong>（违反邱主任 04:25“别让人家先写保证清干净”及沧汀工具评估规范）。
              </span>
            </div>
          )}
        </div>

        {/* 决策 2：CRM 16 万泡沫处理 */}
        <div className="rounded-xl border border-slate-200/90 bg-slate-50/40 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-slate-900">
              拍板 B｜系统项目卡（CT-26114）原“预估 16 万”修正方式
            </h3>
            <span className="text-[11px] text-slate-500">影响：CRM 项目卡金额与结算风险字段</span>
          </div>
          <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => onChangeCrmAmount('deflate_to_pending')}
              className={`flex flex-col items-start rounded-xl border p-3 text-left transition-all ${
                decisions.crmAmountStrategy === 'deflate_to_pending'
                  ? 'border-sky-500 bg-sky-50/70 ring-1 ring-sky-500'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex w-full items-center justify-between">
                <span className="inline-flex items-center gap-1 rounded-md bg-sky-100 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800">
                  <Sparkles className="h-2.5 w-2.5" />
                  AI 推荐 · 挤出泡沫
                </span>
                {decisions.crmAmountStrategy === 'deflate_to_pending' && (
                  <Check className="h-4 w-4 text-sky-600" />
                )}
              </div>
              <span className="mt-1.5 text-xs font-semibold text-slate-900">
                下调为“待商务核定（仅一期坝检）”并标记维修框架待核
              </span>
              <span className="mt-1 text-[11px] text-slate-600">
                与下方填入的商务核定单价实时联动，保持团队销售漏斗预测真实。
              </span>
            </button>

            <button
              type="button"
              onClick={() => onChangeCrmAmount('keep_16w_with_warning')}
              className={`flex flex-col items-start rounded-xl border p-3 text-left transition-all ${
                decisions.crmAmountStrategy === 'keep_16w_with_warning'
                  ? 'border-amber-400 bg-amber-50/60 ring-1 ring-amber-400'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex w-full items-center justify-between">
                <span className="inline-flex items-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                  保守挂账
                </span>
                {decisions.crmAmountStrategy === 'keep_16w_with_warning' && (
                  <Check className="h-4 w-4 text-amber-600" />
                )}
              </div>
              <span className="mt-1.5 text-xs font-semibold text-slate-900">
                暂不改 16 万原值，仅追加“业主未听闻”风险备注
              </span>
              <span className="mt-1 text-[11px] text-slate-600">
                保留历史口头预估数字，但会在周报中造成虚高业绩预期。
              </span>
            </button>
          </div>
        </div>

        {/* 决策 3：跨项目串台消息剥离 */}
        <div className="rounded-xl border border-slate-200/90 bg-slate-50/40 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-slate-900">
              拍板 C｜贺旭串台事项（望桐桥 7 号墩表打印缺列调 PDF）处理
            </h3>
            <span className="text-[11px] text-slate-500">影响：跨项目待办归档 & 贺旭微信回执</span>
          </div>
          <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => onChangeCrossProject('split_to_ct26110')}
              className={`flex flex-col items-start rounded-xl border p-3 text-left transition-all ${
                decisions.crossProjectStrategy === 'split_to_ct26110'
                  ? 'border-sky-500 bg-sky-50/70 ring-1 ring-sky-500'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex w-full items-center justify-between">
                <span className="inline-flex items-center gap-1 rounded-md bg-sky-100 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800">
                  <Sparkles className="h-2.5 w-2.5" />
                  AI 推荐 · 跨项目隔离
                </span>
                {decisions.crossProjectStrategy === 'split_to_ct26110' && (
                  <Check className="h-4 w-4 text-sky-600" />
                )}
              </div>
              <span className="mt-1.5 text-xs font-semibold text-slate-900">
                剥离转入「CT-26110 北洄河桥梁项目」，并在给贺旭消息末附回执
              </span>
              <span className="mt-1 text-[11px] text-slate-600">
                既不漏掉老代理交代的急活，又防止把桥梁巡查表混进砚湖水库记录。
              </span>
            </button>

            <button
              type="button"
              onClick={() => onChangeCrossProject('keep_in_current')}
              className={`flex flex-col items-start rounded-xl border p-3 text-left transition-all ${
                decisions.crossProjectStrategy === 'keep_in_current'
                  ? 'border-slate-400 bg-slate-100/70 ring-1 ring-slate-400'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex w-full items-center justify-between">
                <span className="inline-flex items-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                  不分流
                </span>
                {decisions.crossProjectStrategy === 'keep_in_current' && (
                  <Check className="h-4 w-4 text-slate-700" />
                )}
              </div>
              <span className="mt-1.5 text-xs font-semibold text-slate-900">
                暂留在当前水库拜访备忘中，不单独建跨项目待办
              </span>
              <span className="mt-1 text-[11px] text-slate-600">
                省去跨单归档，但后续回看桥梁项目记录时容易漏追进度。
              </span>
            </button>
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3.5">
        <p className="text-xs text-slate-500">
          提示：切换上方任意拍板项，下方 Step 3 的三方跟进草稿与 CRM 更新字段都会立即联动重算。
        </p>
        <button
          type="button"
          onClick={onConfirmDecisions}
          className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-sky-700"
        >
          <Check className="h-3.5 w-3.5" />
          确认拍板并核验下方跟进包
        </button>
      </div>
    </section>
  );
}
