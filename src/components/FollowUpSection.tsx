import { useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Flame,
  Lock,
  RotateCcw,
  Sparkles,
  Undo2,
  Users,
  Wrench,
} from 'lucide-react';
import { QIU_LANDMINE_PRESETS, SCENE_META } from '../data/sceneC';
import type {
  CrmFieldDiff,
  DecisionState,
  EvidenceRef,
  GuardrailRuleResult,
  OutputTabKey,
  ScopeStrategy,
} from '../types/copilot';

type DraftTabKey = Exclude<OutputTabKey, 'crm'>;

interface FollowUpSectionProps {
  activeTab: OutputTabKey;
  onSelectTab: (tab: OutputTabKey) => void;
  decisions: DecisionState;
  onQuickFixScope: (scope: ScopeStrategy) => void;
  qiuDraft: string;
  onChangeQiuDraft: (val: string) => void;
  onResetQiuDraft: () => void;
  heDraft: string;
  onChangeHeDraft: (val: string) => void;
  onResetHeDraft: () => void;
  internalDraft: string;
  onChangeInternalDraft: (val: string) => void;
  onResetInternalDraft: () => void;
  verifiedPriceWan: string;
  onChangeVerifiedPrice: (val: string) => void;
  qiuGuardrails: GuardrailRuleResult[];
  heGuardrails: GuardrailRuleResult[];
  internalGuardrails: GuardrailRuleResult[];
  crmDiffs: CrmFieldDiff[];
  readyMap: Record<OutputTabKey, boolean>;
  onToggleReady: (tab: OutputTabKey, copyText?: string) => void;
  onSelectEvidence: (ev: EvidenceRef) => void;
  hasApiKey: boolean;
  rewritingTab: DraftTabKey | null;
  aiRewriteErrors: Record<DraftTabKey, string | null>;
  onRunAiRewrite: (tab: DraftTabKey, instruction: string) => Promise<void>;
  onOpenByokModal: () => void;
}

export function FollowUpSection({
  activeTab,
  onSelectTab,
  decisions,
  onQuickFixScope,
  qiuDraft,
  onChangeQiuDraft,
  onResetQiuDraft,
  heDraft,
  onChangeHeDraft,
  onResetHeDraft,
  internalDraft,
  onChangeInternalDraft,
  onResetInternalDraft,
  verifiedPriceWan,
  onChangeVerifiedPrice,
  qiuGuardrails,
  heGuardrails,
  internalGuardrails,
  crmDiffs,
  readyMap,
  onToggleReady,
  onSelectEvidence,
  hasApiKey,
  rewritingTab,
  aiRewriteErrors,
  onRunAiRewrite,
  onOpenByokModal,
}: FollowUpSectionProps) {
  const [rewritePrompts, setRewritePrompts] = useState<Record<DraftTabKey, string>>({
    qiu: '',
    he: '',
    internal: '',
  });

  const hasBlock = (rules: GuardrailRuleResult[]) =>
    rules.some((r) => !r.passed && r.severity === 'block');
  const hasWarn = (rules: GuardrailRuleResult[]) =>
    rules.some((r) => !r.passed && r.severity === 'warn');

  const qiuBlocked = hasBlock(qiuGuardrails);
  const heBlocked = hasBlock(heGuardrails);
  const heWarn = hasWarn(heGuardrails);
  const internalBlocked = hasBlock(internalGuardrails);
  const internalWarn = hasWarn(internalGuardrails);

  const hePriceRule = heGuardrails.find((r) => r.ruleId === 'he-price-slot');
  const heOvercommitRule = heGuardrails.find((r) => r.ruleId === 'he-no-clearing-overcommit');

  const getHeStatusHint = (): string => {
    if (hePriceRule && !hePriceRule.passed) {
      return !verifiedPriceWan.trim() ? '待填核价槽' : '核价口径未对齐';
    }
    if (heOvercommitRule && !heOvercommitRule.passed) {
      return '越界风控锁止';
    }
    if (readyMap.he) return '已核发就绪';
    if (heWarn) return '通过（含提示）';
    return '核价与风控通过';
  };

  const tabConfigs: Array<{
    key: OutputTabKey;
    title: string;
    deadline: string;
    icon: typeof Building2;
    blocked: boolean;
    warned: boolean;
    ready: boolean;
    statusHint: string;
  }> = [
    {
      key: 'qiu',
      title: '发业主 · 邱主任',
      deadline: '周三下午前',
      icon: Building2,
      blocked: qiuBlocked,
      warned: false,
      ready: readyMap.qiu && !qiuBlocked,
      statusHint: qiuBlocked ? '触发红线锁止' : readyMap.qiu ? '已核发就绪' : '3 项红线通过',
    },
    {
      key: 'he',
      title: '发代理 · 贺旭',
      deadline: '周五 12:00 前',
      icon: Users,
      blocked: heBlocked,
      warned: !heBlocked && heWarn,
      ready: readyMap.he && !heBlocked,
      statusHint: getHeStatusHint(),
    },
    {
      key: 'internal',
      title: '对内 · 工具研发组',
      deadline: '今日发起评估',
      icon: Wrench,
      blocked: internalBlocked,
      warned: !internalBlocked && internalWarn,
      ready: readyMap.internal && !internalBlocked,
      statusHint: internalBlocked
        ? '缺关键工况描述'
        : readyMap.internal
          ? '已核发就绪'
          : internalWarn
            ? '通过（含提示）'
            : '评估要素完整',
    },
    {
      key: 'crm',
      title: 'CRM 项目卡写回',
      deadline: '系统状态更新',
      icon: Database,
      blocked: false,
      warned: false,
      ready: readyMap.crm,
      statusHint: readyMap.crm ? '已同步系统' : `修正 ${crmDiffs.length} 项字段`,
    },
  ];

  const currentRules =
    activeTab === 'qiu'
      ? qiuGuardrails
      : activeTab === 'he'
        ? heGuardrails
        : activeTab === 'internal'
          ? internalGuardrails
          : [];

  const currentBlocked =
    activeTab === 'qiu'
      ? qiuBlocked
      : activeTab === 'he'
        ? heBlocked
        : activeTab === 'internal'
          ? internalBlocked
          : false;

  const currentWarned =
    activeTab === 'he' ? heWarn : activeTab === 'internal' ? internalWarn : false;

  const currentDraft =
    activeTab === 'qiu'
      ? qiuDraft
      : activeTab === 'he'
        ? heDraft
        : activeTab === 'internal'
          ? internalDraft
          : '';

  const handleDraftEdit = (val: string) => {
    if (activeTab === 'qiu') onChangeQiuDraft(val);
    else if (activeTab === 'he') onChangeHeDraft(val);
    else if (activeTab === 'internal') onChangeInternalDraft(val);
  };

  const handleResetCurrent = () => {
    if (activeTab === 'qiu') onResetQiuDraft();
    else if (activeTab === 'he') onResetHeDraft();
    else if (activeTab === 'internal') onResetInternalDraft();
  };

  const readyCount = [
    readyMap.qiu && !qiuBlocked,
    readyMap.he && !heBlocked,
    readyMap.internal && !internalBlocked,
    readyMap.crm,
  ].filter(Boolean).length;

  const isSplitScope = decisions.scopeStrategy === 'split_and_hold_clearing';

  return (
    <section
      id="step3-section"
      aria-labelledby="step3-heading"
      className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-sky-600 text-xs font-bold text-white">
              3
            </span>
            <h2 id="step3-heading" className="text-base font-semibold text-slate-900">
              分对象防踩雷跟进包 & 项目卡同步
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            按业主、代理、内部研发隔离信息口径，内置实时禁忌红线守卫与商务核价门禁，防止误发踩雷。
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
            跟进闭环进度：{readyCount} / 4 已就绪
          </span>
        </div>
      </div>

      {/* 四个交付对象切换卡片 */}
      <div role="tablist" aria-label="分对象跟进包" className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {tabConfigs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              id={`followup-tab-${tab.key}`}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-controls={`followup-panel-${tab.key}`}
              onClick={() => onSelectTab(tab.key)}
              className={`flex flex-col items-start rounded-xl border p-2.5 text-left transition-all ${
                isActive
                  ? 'border-sky-500 bg-sky-50/75 ring-1 ring-sky-500'
                  : 'border-slate-200/80 bg-slate-50/50 hover:border-slate-300 hover:bg-slate-100/60'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-1">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                  <Icon className={`h-3.5 w-3.5 ${isActive ? 'text-sky-600' : 'text-slate-500'}`} />
                  {tab.title}
                </span>
              </div>
              <span className="mt-0.5 text-[11px] text-slate-500">{tab.deadline}</span>
              <span
                className={`mt-1.5 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                  tab.ready
                    ? 'bg-emerald-100 text-emerald-800'
                    : tab.blocked
                      ? 'bg-rose-100 text-rose-800'
                      : tab.warned
                        ? 'bg-amber-100 text-amber-900'
                        : 'bg-sky-100 text-sky-800'
                }`}
              >
                {tab.ready ? (
                  <Check className="h-2.5 w-2.5" />
                ) : tab.blocked ? (
                  <Lock className="h-2.5 w-2.5" />
                ) : tab.warned ? (
                  <AlertTriangle className="h-2.5 w-2.5" />
                ) : (
                  <CheckCircle2 className="h-2.5 w-2.5" />
                )}
                {tab.statusHint}
              </span>
            </button>
          );
        })}
      </div>

      {/* 非 CRM 页：实时红线检测面板 + 专项门禁控件 + 草稿编辑框 */}
      {activeTab !== 'crm' ? (
        <div
          id={`followup-panel-${activeTab}`}
          role="tabpanel"
          aria-labelledby={`followup-tab-${activeTab}`}
          className="mt-4 space-y-3.5"
        >
          {/* 邱主任专属：可切换（按下去注入，再按撤回）的试测踩雷胶囊栏 */}
          {activeTab === 'qiu' && (
            <div className="rounded-xl border border-amber-200/80 bg-amber-50/50 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-amber-950">
                  <Flame className="h-3.5 w-3.5 text-amber-600" />
                  体验实时红线拦截（点击注入踩雷句，再点一次即可移除，也可直接在下方文本框打字测试）：
                </span>
                <button
                  type="button"
                  onClick={onResetQiuDraft}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                >
                  <RotateCcw className="h-3 w-3" />
                  恢复合规草稿
                </button>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {QIU_LANDMINE_PRESETS.map((preset) => {
                  const trimmed = preset.injectedText.trim();
                  const isInjected = qiuDraft.includes(trimmed);
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={isInjected}
                      title={preset.description}
                      onClick={() => {
                        if (isInjected) {
                          const removed = qiuDraft
                            .replace(preset.injectedText, '')
                            .replace(trimmed, '')
                            .trimEnd();
                          onChangeQiuDraft(removed);
                        } else {
                          onChangeQiuDraft(`${qiuDraft.trimEnd()}${preset.injectedText}`);
                        }
                      }}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium shadow-sm transition-colors ${
                        isInjected
                          ? 'border-rose-400 bg-rose-600 text-white hover:bg-rose-700'
                          : 'border-amber-300 bg-white text-amber-900 hover:border-rose-400 hover:bg-rose-50 hover:text-rose-800'
                      }`}
                    >
                      {isInjected
                        ? `✓ 已注入：${preset.label.replace(/^\+\s*试填踩雷：/, '')}（再点移除）`
                        : preset.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 贺旭专属：商务核价必填槽门禁（人机职责边界核心交互，随 Step 2 策略联动文案） */}
          {activeTab === 'he' && (
            <div
              className={`rounded-xl border p-3.5 ${
                isSplitScope
                  ? 'border-sky-200 bg-sky-50/50'
                  : 'border-amber-300 bg-amber-50/60'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold text-slate-900">
                    商务核价必填槽（AI 严守边界，不替销售编造具体报价金额）
                  </h3>
                  <p className="mt-0.5 text-[11px] text-slate-600">
                    {isSplitScope
                      ? '当前已按“一期坝检可报 / 二期清杂留空”拆清边界，请填入经商务核定的一期单趟坝检价格以解锁发送：'
                      : '⚠️ 当前 Step 2 处于“合并打包试抓”高风险口径，即使填入暂估总价，下方清杂工程风控仍会锁止发送：'}
                  </p>
                </div>
                {verifiedPriceWan && (
                  <button
                    type="button"
                    onClick={() => onChangeVerifiedPrice('')}
                    className="text-[11px] font-medium text-slate-500 underline hover:text-slate-800"
                  >
                    清空金额重测门禁锁止
                  </button>
                )}
              </div>

              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs shadow-sm focus-within:border-sky-500 focus-within:ring-1 focus-within:ring-sky-500">
                  <span className="text-slate-500">
                    {isSplitScope ? '一期坝检核定概算：' : '合并打包暂估总价：'}
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={verifiedPriceWan}
                    onChange={(e) => onChangeVerifiedPrice(e.target.value)}
                    placeholder="如 4.8"
                    aria-label="商务核定金额（万元）"
                    className="w-16 font-mono text-xs font-semibold text-slate-900 outline-none placeholder:font-normal placeholder:text-slate-400"
                  />
                  <span className="font-medium text-slate-700">万元</span>
                </label>

                {isSplitScope && (
                  <button
                    type="button"
                    onClick={() => onChangeVerifiedPrice('4.8')}
                    className="inline-flex items-center gap-1 rounded-lg border border-sky-300 bg-white px-2.5 py-1.5 text-xs font-medium text-sky-800 shadow-sm transition-colors hover:bg-sky-100"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-sky-600" />
                    模拟向商务闫姐核价填入：4.8 万元（单次坝检含差旅）
                  </button>
                )}
              </div>
            </div>
          )}

          {/* 实时禁忌红线与门禁校验结果列表 */}
          <div className="space-y-2 rounded-xl border border-slate-200/90 bg-slate-50/60 p-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800">
                客户禁忌红线与职责门禁实时校验
              </span>
              <span
                className={`text-[11px] font-semibold ${
                  currentBlocked
                    ? 'text-rose-700'
                    : currentWarned
                      ? 'text-amber-700'
                      : 'text-emerald-700'
                }`}
              >
                {currentBlocked
                  ? '⛔ 存在阻断项，发送已锁止'
                  : currentWarned
                    ? '⚠️ 硬红线通过（含 1 项完整性提示）'
                    : '✅ 全部红线与职责校验已通过'}
              </span>
            </div>

            {currentRules.map((rule) => {
              const isBlockFail = !rule.passed && rule.severity === 'block';

              return (
                <div
                  key={rule.ruleId}
                  className={`rounded-lg border p-2.5 text-xs transition-all ${
                    rule.passed
                      ? 'border-emerald-200/80 bg-white'
                      : isBlockFail
                        ? 'border-rose-300 bg-rose-50/90 shadow-sm'
                        : 'border-amber-300 bg-amber-50/85'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-semibold">
                      {rule.passed ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      ) : isBlockFail ? (
                        <AlertOctagon className="h-4 w-4 shrink-0 text-rose-600" />
                      ) : (
                        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                      )}
                      <span
                        className={
                          rule.passed
                            ? 'text-slate-800'
                            : isBlockFail
                              ? 'text-rose-950'
                              : 'text-amber-950'
                        }
                      >
                        {rule.title}
                      </span>
                    </div>

                    <button
                      type="button"
                      title={rule.evidence.quote}
                      onClick={() => onSelectEvidence(rule.evidence)}
                      className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:border-sky-300 hover:text-sky-700"
                    >
                      依据：{rule.evidence.label}
                      <ArrowUpRight className="h-3 w-3" />
                    </button>
                  </div>

                  {!rule.passed && rule.matchedTerms.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span
                        className={`text-[11px] font-medium ${
                          isBlockFail ? 'text-rose-800' : 'text-amber-900'
                        }`}
                      >
                        {isBlockFail ? '命中阻断项：' : '完整性提示：'}
                      </span>
                      {rule.matchedTerms.map((term) => (
                        <span
                          key={term}
                          className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold ${
                            isBlockFail
                              ? 'bg-rose-200/70 text-rose-950'
                              : 'bg-amber-200/75 text-amber-950'
                          }`}
                        >
                          {term}
                        </span>
                      ))}
                      {rule.ruleId === 'he-no-clearing-overcommit' &&
                        decisions.scopeStrategy === 'bundle_tentative' && (
                          <button
                            type="button"
                            onClick={() => onQuickFixScope('split_and_hold_clearing')}
                            className="ml-auto inline-flex items-center gap-1 rounded-md bg-rose-700 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-rose-800"
                          >
                            一键切回「拆项留空」安全策略
                          </button>
                        )}
                    </div>
                  )}

                  <p
                    className={`mt-1 text-[11px] leading-relaxed ${
                      rule.passed
                        ? 'text-slate-500'
                        : isBlockFail
                          ? 'text-rose-900'
                          : 'text-amber-900'
                    }`}
                  >
                    {rule.rationale}
                  </p>

                  {!rule.passed && (
                    <p
                      className={`mt-1 rounded bg-white/85 px-2 py-1 text-[11px] text-slate-700 ring-1 ring-inset ${
                        isBlockFail ? 'ring-rose-200/80' : 'ring-amber-200/80'
                      }`}
                    >
                      <strong>原文记录：</strong>“{rule.evidence.quote}”
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {/* 草稿编辑框（按 activeTab 隔离实例，避免切 Tab 残留滚动位） */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor={`followup-draft-editor-${activeTab}`}
                className="text-xs font-semibold text-slate-800"
              >
                可编辑发送草稿（任意改字均实时重跑上方红线检测）
              </label>
              <button
                type="button"
                onClick={handleResetCurrent}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800"
              >
                <RotateCcw className="h-3 w-3" />
                重置本页默认草稿
              </button>
            </div>
            <textarea
              key={activeTab}
              id={`followup-draft-editor-${activeTab}`}
              rows={12}
              value={currentDraft}
              onChange={(e) => handleDraftEdit(e.target.value)}
              className={`w-full rounded-xl border p-3.5 text-[13px] leading-relaxed text-slate-900 shadow-inner outline-none transition-colors ${
                currentBlocked
                  ? 'border-rose-300 bg-rose-50/20 focus:border-rose-500 focus:ring-1 focus:ring-rose-500'
                  : 'border-slate-300 bg-white focus:border-sky-500 focus:ring-1 focus:ring-sky-500'
              }`}
            />
          </div>

          {/* 可选：BYOK 真实大模型语气微调栏（按 Tab 独立保存输入与报错状态） */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={rewritePrompts[activeTab]}
                onChange={(e) =>
                  setRewritePrompts((prev) => ({ ...prev, [activeTab]: e.target.value }))
                }
                placeholder="可选实时 AI 改写（如：语气更精炼些，控制在 180 字以内）"
                className="min-w-[220px] flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-sky-400"
              />
              {hasApiKey ? (
                <button
                  type="button"
                  disabled={rewritingTab !== null || !rewritePrompts[activeTab].trim()}
                  onClick={() => {
                    const instruction = rewritePrompts[activeTab].trim();
                    if (instruction) {
                      void onRunAiRewrite(activeTab, instruction);
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {rewritingTab === activeTab ? '大模型改写中…' : '调用实时 AI 改写'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenByokModal}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  <Sparkles className="h-3.5 w-3.5 text-sky-600" />
                  配置自带 Key 体验实时改写
                </button>
              )}
            </div>
            {aiRewriteErrors[activeTab] && (
              <p className="mt-1.5 text-[11px] text-rose-600">{aiRewriteErrors[activeTab]}</p>
            )}
          </div>

          {/* 底部发送确认 / 锁定主按钮 */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
            <span className="text-xs text-slate-500">
              {currentBlocked
                ? '请先消除上方红色阻断项（或对齐商务核价槽），再复制发出。'
                : readyMap[activeTab]
                  ? '内容已标记就绪；如需继续修改可随时点击右侧撤回标记。'
                  : '校验通过，点击右侧按钮即可复制文本并标记本对象跟进就绪。'}
            </span>

            {readyMap[activeTab] && !currentBlocked ? (
              <button
                type="button"
                onClick={() => onToggleReady(activeTab)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100"
              >
                <Undo2 className="h-3.5 w-3.5" />
                已就绪（点击可撤回修改）
              </button>
            ) : (
              <button
                type="button"
                disabled={currentBlocked}
                onClick={() => onToggleReady(activeTab, currentDraft)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold shadow-sm transition-all ${
                  currentBlocked
                    ? 'cursor-not-allowed bg-rose-100 text-rose-700 ring-1 ring-inset ring-rose-200'
                    : 'bg-sky-600 text-white hover:bg-sky-700'
                }`}
              >
                {currentBlocked ? (
                  <>
                    <Lock className="h-3.5 w-3.5" />
                    红线/核价门禁已锁定发送
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    复制文本并标记本项就绪
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      ) : (
        /* CRM 项目卡字段级 Diff 更新与跨项目工单分流页 */
        <div
          id="followup-panel-crm"
          role="tabpanel"
          aria-labelledby="followup-tab-crm"
          className="mt-4 space-y-3.5"
        >
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs text-slate-600">
            对比 <strong className="text-slate-800">12 月 15 日原项目卡</strong> 与{' '}
            <strong className="text-sky-800">12 月 22 日拜访后纠偏版本</strong>（随上方拍板策略及商务核定金额实时更新）：
          </div>

          <div className="space-y-2.5">
            {crmDiffs.map((diff) => (
              <div key={diff.field} className="rounded-xl border border-slate-200/90 bg-white p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-900">{diff.field}</span>
                    <span
                      className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                        diff.changeType === 'corrected'
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-sky-100 text-sky-800'
                      }`}
                    >
                      {diff.changeType === 'corrected' ? '纠偏改写' : '新增沉淀'}
                    </span>
                  </div>
                  {diff.evidence && (
                    <button
                      type="button"
                      onClick={() => onSelectEvidence(diff.evidence!)}
                      className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-2 py-0.5 text-[11px] text-slate-600 hover:border-sky-300 hover:text-sky-700"
                    >
                      依据：{diff.evidence.label}
                      <ArrowUpRight className="h-3 w-3" />
                    </button>
                  )}
                </div>

                <div className="mt-2 grid gap-2 text-xs sm:grid-cols-2">
                  <div className="rounded-lg border border-rose-200/60 bg-rose-50/35 p-2.5 text-slate-600">
                    <span className="block text-[10px] font-semibold text-rose-700">更新前（12/15 原卡）</span>
                    <p className="mt-0.5 line-through decoration-rose-400/70">{diff.before}</p>
                  </div>
                  <div className="rounded-lg border border-emerald-200/80 bg-emerald-50/35 p-2.5 text-slate-900">
                    <span className="block text-[10px] font-semibold text-emerald-700">更新后（12/22 核实）</span>
                    <p className="mt-0.5 font-medium">{diff.after}</p>
                  </div>
                </div>
                <p className="mt-1.5 text-[11px] text-slate-500">变更原因：{diff.reason}</p>
              </div>
            ))}
          </div>

          {/* 跨项目联动回执卡片 */}
          {decisions.crossProjectStrategy === 'split_to_ct26110' && (
            <div className="flex items-start justify-between gap-3 rounded-xl border border-violet-200 bg-violet-50/50 p-3.5 text-xs">
              <div>
                <span className="inline-flex items-center gap-1 font-semibold text-violet-950">
                  <ArrowRight className="h-3.5 w-3.5 text-violet-600" />
                  跨项目工单已自动准备就绪：{SCENE_META.relatedBridgeProjectId}{' '}
                  {SCENE_META.relatedBridgeProjectName}
                </span>
                <p className="mt-1 text-violet-900/85">
                  待办内容：调整《望桐桥 7 号墩巡查影像索引表》打印分页（修复许工反馈的最右列裁切缺失），导出 PDF 发贺旭。
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-violet-100 px-2.5 py-0.5 text-[11px] font-medium text-violet-800">
                已隔离归档
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
            <span className="text-xs text-slate-500">
              注：此处写回操作为前端系统模拟（Simulated CRM Writeback），展示完整数据闭环。
            </span>
            {readyMap.crm ? (
              <button
                type="button"
                onClick={() => onToggleReady('crm')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
              >
                <Undo2 className="h-3.5 w-3.5" />
                已模拟写回沧汀 CRM（点击可撤销）
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onToggleReady('crm')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-sky-700"
              >
                <Database className="h-3.5 w-3.5" />
                确认写回沧汀销售系统（模拟）
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
