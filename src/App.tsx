import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Compass,
  FileSearch,
  KeyRound,
  RotateCcw,
  X,
} from 'lucide-react';
import { callOpenAiCompatibleChat, type LlmConfig } from './ai/llmClient';
import { buildDraftRewritePrompt } from './ai/prompts';
import { ByokModal } from './components/ByokModal';
import { DecisionSection } from './components/DecisionSection';
import { DesignDrawer } from './components/DesignDrawer';
import { FollowUpSection } from './components/FollowUpSection';
import { ReconciliationSection } from './components/ReconciliationSection';
import { SourceMaterialPane } from './components/SourceMaterialPane';
import { PRODUCT_CONTEXT, SCENE_META } from './data/sceneC';
import {
  PRICE_SLOT_TOKEN,
  composeHeDraft,
  composeInternalDraft,
  composeQiuDraft,
  computeCrmDiffs,
} from './engine/draftComposer';
import {
  checkHeGuardrails,
  checkInternalGuardrails,
  checkQiuGuardrails,
} from './engine/guardrails';
import type {
  CrmAmountStrategy,
  CrossProjectStrategy,
  DecisionState,
  EvidenceRef,
  OutputTabKey,
  ScopeStrategy,
  SourceType,
} from './types/copilot';

const INITIAL_DECISIONS: DecisionState = {
  scopeStrategy: 'split_and_hold_clearing',
  crmAmountStrategy: 'deflate_to_pending',
  crossProjectStrategy: 'split_to_ct26110',
  decisionsConfirmed: false,
};

const INITIAL_READY_MAP: Record<OutputTabKey, boolean> = {
  qiu: false,
  he: false,
  internal: false,
  crm: false,
};

export default function App() {
  // 左侧材料区状态
  const [activeSource, setActiveSource] = useState<SourceType>('transcript');
  const [highlightedTargetId, setHighlightedTargetId] = useState<string | null>('tr-0143');
  const [activeEvidence, setActiveEvidence] = useState<EvidenceRef | null>(null);
  const [showResolvedAsr, setShowResolvedAsr] = useState<boolean>(true);

  // 窄屏视图切换（手机/平板单栏时不迷路）
  const [mobilePane, setMobilePane] = useState<'workbench' | 'sources'>('workbench');

  // Step 2 拍板决策状态
  const [decisions, setDecisions] = useState<DecisionState>(INITIAL_DECISIONS);

  // Step 3 跟进草稿与商务核价槽状态
  const [activeOutputTab, setActiveOutputTab] = useState<OutputTabKey>('qiu');
  const [verifiedPriceWan, setVerifiedPriceWan] = useState<string>('');
  const [qiuDraft, setQiuDraft] = useState<string>(() => composeQiuDraft());
  const [heDraft, setHeDraft] = useState<string>(() => composeHeDraft(INITIAL_DECISIONS, ''));
  const [internalDraft, setInternalDraft] = useState<string>(() =>
    composeInternalDraft(INITIAL_DECISIONS),
  );
  const [readyMap, setReadyMap] = useState<Record<OutputTabKey, boolean>>(INITIAL_READY_MAP);

  // 顶部抽屉、弹窗与轻提示
  const [designDrawerOpen, setDesignDrawerOpen] = useState(false);
  const [byokModalOpen, setByokModalOpen] = useState(false);
  const [showQuickGuide, setShowQuickGuide] = useState(true);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // 可选实时大模型 BYOK 状态
  const [llmConfig, setLlmConfig] = useState<LlmConfig>({
    baseUrl: 'https://api.deepseek.com/v1',
    apiKey: '',
    model: 'deepseek-chat',
  });
  const [isAiRewriting, setIsAiRewriting] = useState(false);
  const [aiRewriteError, setAiRewriteError] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 2800);
  };

  // 实时计算各对象红线守卫与 CRM Diff
  const qiuGuardrails = useMemo(() => checkQiuGuardrails(qiuDraft), [qiuDraft]);
  const heGuardrails = useMemo(
    () => checkHeGuardrails(heDraft, verifiedPriceWan, decisions),
    [heDraft, verifiedPriceWan, decisions],
  );
  const internalGuardrails = useMemo(
    () => checkInternalGuardrails(internalDraft),
    [internalDraft],
  );
  const crmDiffs = useMemo(
    () => computeCrmDiffs(decisions, verifiedPriceWan),
    [decisions, verifiedPriceWan],
  );

  // 点击任意原文证据锚点：切换左侧材料标签页并滚动高亮，窄屏下切至原文面板并提供一键返回
  const handleJumpToEvidence = (ev: EvidenceRef) => {
    setActiveSource(ev.source);
    setActiveEvidence(ev);
    setHighlightedTargetId(null);
    window.requestAnimationFrame(() => {
      setHighlightedTargetId(ev.targetId);
    });
    if (window.innerWidth < 1024) {
      setMobilePane('sources');
    }
  };

  // Step 2 拍板变更：同步更新关联草稿并撤销受影响项的已就绪状态
  const handleScopeChange = (scopeStrategy: ScopeStrategy) => {
    const next = { ...decisions, scopeStrategy };
    setDecisions(next);
    setHeDraft(composeHeDraft(next, verifiedPriceWan));
    setInternalDraft(composeInternalDraft(next));
    setReadyMap((prev) => ({ ...prev, he: false, internal: false, crm: false }));
  };

  const handleCrmAmountChange = (crmAmountStrategy: CrmAmountStrategy) => {
    setDecisions((prev) => ({ ...prev, crmAmountStrategy }));
    setReadyMap((prev) => ({ ...prev, crm: false }));
  };

  const handleCrossProjectChange = (crossProjectStrategy: CrossProjectStrategy) => {
    const next = { ...decisions, crossProjectStrategy };
    setDecisions(next);
    setHeDraft(composeHeDraft(next, verifiedPriceWan));
    setReadyMap((prev) => ({ ...prev, he: false, crm: false }));
  };

  // 商务核价必填槽变更：局部精准替换草稿中的价格槽位，保留用户对其他段落的手工编辑
  const handleVerifiedPriceChange = (val: string) => {
    const sanitized = val.replace(/[^\d.]/g, '');
    const prevToken = verifiedPriceWan.trim()
      ? `${verifiedPriceWan.trim()} 万元`
      : PRICE_SLOT_TOKEN;
    const nextToken = sanitized.trim() ? `${sanitized.trim()} 万元` : PRICE_SLOT_TOKEN;

    setVerifiedPriceWan(sanitized);
    setHeDraft((prevDraft) =>
      prevDraft.includes(prevToken)
        ? prevDraft.replace(prevToken, nextToken)
        : composeHeDraft(decisions, sanitized),
    );
    setReadyMap((prev) => ({ ...prev, he: false, crm: false }));
  };

  // 复制并切换就绪状态（按下去有回应，再按可撤回）
  const handleToggleReady = (tab: OutputTabKey, copyText?: string) => {
    const nextReady = !readyMap[tab];
    setReadyMap((prev) => ({ ...prev, [tab]: nextReady }));
    if (nextReady) {
      if (copyText && navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(copyText).catch(() => {});
      }
      showToast(
        tab === 'crm'
          ? '已模拟写回沧汀销售系统（CT-26114 及跨项目工单状态已更新）'
          : '已复制合规跟进文本到剪贴板，并标记为就绪',
      );
    } else {
      showToast('已撤回就绪标记，可继续编辑内容');
    }
  };

  // 可选实时大模型 BYOK 草稿微调
  const handleRunAiRewrite = async (
    tab: Exclude<OutputTabKey, 'crm'>,
    instruction: string,
  ) => {
    setIsAiRewriting(true);
    setAiRewriteError(null);
    try {
      const currentDraft =
        tab === 'qiu' ? qiuDraft : tab === 'he' ? heDraft : internalDraft;
      const promptPair = buildDraftRewritePrompt({
        recipientTab: tab,
        currentDraft,
        userInstruction: instruction,
        decisions,
        verifiedPriceWan,
      });
      const rewritten = await callOpenAiCompatibleChat({
        config: llmConfig,
        system: promptPair.system,
        user: promptPair.user,
      });
      if (tab === 'qiu') setQiuDraft(rewritten);
      else if (tab === 'he') setHeDraft(rewritten);
      else setInternalDraft(rewritten);
      setReadyMap((prev) => ({ ...prev, [tab]: false }));
      showToast('实时 AI 改写完成，红线守卫已完成复检');
    } catch (err) {
      setAiRewriteError(err instanceof Error ? err.message : '实时改写调用失败');
    } finally {
      setIsAiRewriting(false);
    }
  };

  // 一键重置完整演示流程
  const handleResetAll = () => {
    setDecisions(INITIAL_DECISIONS);
    setVerifiedPriceWan('');
    setQiuDraft(composeQiuDraft());
    setHeDraft(composeHeDraft(INITIAL_DECISIONS, ''));
    setInternalDraft(composeInternalDraft(INITIAL_DECISIONS));
    setReadyMap(INITIAL_READY_MAP);
    setActiveOutputTab('qiu');
    setActiveSource('transcript');
    setShowResolvedAsr(true);
    setHighlightedTargetId('tr-0143');
    setActiveEvidence(null);
    setAiRewriteError(null);
    showToast('已重置回林可刚结束砚湖水库拜访时的初始复盘状态');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* 顶部工作台导航栏 */}
      <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-600 text-white shadow-sm">
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-sm font-bold tracking-tight text-slate-900 sm:text-base">
                  沧汀销售助手 · 战后复盘工作台
                </h1>
                <span className="rounded-md bg-sky-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-sky-800 ring-1 ring-inset ring-sky-200">
                  {SCENE_META.projectId}
                </span>
                <span className="hidden text-xs text-slate-500 md:inline">
                  {SCENE_META.projectName}
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                当前视角：销售 <strong>{SCENE_META.salesOwner}</strong> ｜ {SCENE_META.workbenchTime} ｜ 主打机型：{PRODUCT_CONTEXT.productName}（{PRODUCT_CONTEXT.productCategory}）
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setByokModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50"
            >
              <KeyRound className="h-3.5 w-3.5 text-sky-600" />
              <span className="hidden sm:inline">
                {llmConfig.apiKey ? '实时 AI 已就绪' : 'Prompt & 实时 AI'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setDesignDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50/80 px-3 py-1.5 text-xs font-semibold text-sky-900 transition-colors hover:bg-sky-100"
            >
              <BookOpen className="h-3.5 w-3.5 text-sky-700" />
              设计思考与边界
            </button>

            <button
              type="button"
              onClick={handleResetAll}
              title="重置所有拍板与草稿状态，方便重新体验"
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">重置</span>
            </button>
          </div>
        </div>

        {/* 移动端/窄屏分栏切换条 */}
        <div className="flex border-t border-slate-200 bg-slate-50 px-4 py-1.5 lg:hidden">
          <div className="grid w-full grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setMobilePane('workbench')}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold ${
                mobilePane === 'workbench'
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'bg-white text-slate-700 ring-1 ring-slate-200'
              }`}
            >
              三步复盘与防踩雷跟进
            </button>
            <button
              type="button"
              onClick={() => setMobilePane('sources')}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold ${
                mobilePane === 'sources'
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'bg-white text-slate-700 ring-1 ring-slate-200'
              }`}
            >
              <FileSearch className="h-3.5 w-3.5" />
              手头 4 份原材 {activeEvidence ? `(${activeEvidence.label})` : ''}
            </button>
          </div>
        </div>
      </header>

      {/* 顶部轻提示 Toast */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          {toastMsg}
        </div>
      )}

      {/* 主体：左源（5列）+ 右办（7列）响应式双栏 */}
      <main className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* 左栏：手头 4 份原始材料 */}
          <div
            className={`lg:col-span-5 ${
              mobilePane === 'sources' ? 'block' : 'hidden lg:block'
            }`}
          >
            {mobilePane === 'sources' && (
              <button
                type="button"
                onClick={() => setMobilePane('workbench')}
                className="mb-3 inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-800 lg:hidden"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                核对完毕，返回刚才的复盘操作位置
              </button>
            )}
            <SourceMaterialPane
              activeSource={activeSource}
              onSelectSource={setActiveSource}
              highlightedTargetId={highlightedTargetId}
              activeEvidence={activeEvidence}
              showResolvedAsr={showResolvedAsr}
              onToggleResolvedAsr={() => setShowResolvedAsr((v) => !v)}
            />
          </div>

          {/* 右栏：三步人机协同闭环 */}
          <div
            className={`space-y-5 lg:col-span-7 ${
              mobilePane === 'workbench' ? 'block' : 'hidden lg:block'
            }`}
          >
            {showQuickGuide && (
              <div className="flex items-start justify-between gap-3 rounded-2xl border border-sky-200/90 bg-sky-50/70 px-4 py-3 text-xs text-sky-950">
                <p className="leading-relaxed">
                  <strong>以销售「林可」身份上手（30 秒走完闭环）：</strong>
                  ① 点卡片上的<strong>原文锚点</strong>核对左侧录音/微信真伪；② 在 Step 2 切换<strong>合并打包</strong>观察下游风控联动；③ 在 Step 3 点<strong>试填踩雷句</strong>或填入<strong>商务核价槽</strong>完成三方跟进与 CRM 写回。
                </p>
                <button
                  type="button"
                  onClick={() => setShowQuickGuide(false)}
                  aria-label="收起操作提示"
                  className="shrink-0 rounded-lg p-1 text-sky-700 hover:bg-sky-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            <ReconciliationSection
              onSelectEvidence={handleJumpToEvidence}
              activeEvidenceId={activeEvidence?.id ?? null}
            />

            <DecisionSection
              decisions={decisions}
              onChangeScope={handleScopeChange}
              onChangeCrmAmount={handleCrmAmountChange}
              onChangeCrossProject={handleCrossProjectChange}
              onConfirmDecisions={() => {
                setDecisions((prev) => ({ ...prev, decisionsConfirmed: true }));
                document
                  .getElementById('step3-section')
                  ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                showToast('拍板策略已确认，请核验下方三方跟进包与核价槽');
              }}
            />

            <FollowUpSection
              activeTab={activeOutputTab}
              onSelectTab={setActiveOutputTab}
              decisions={decisions}
              onQuickFixScope={handleScopeChange}
              qiuDraft={qiuDraft}
              onChangeQiuDraft={(val) => {
                setQiuDraft(val);
                setReadyMap((prev) => ({ ...prev, qiu: false }));
              }}
              onResetQiuDraft={() => {
                setQiuDraft(composeQiuDraft());
                setReadyMap((prev) => ({ ...prev, qiu: false }));
                showToast('已恢复邱主任合规草稿');
              }}
              heDraft={heDraft}
              onChangeHeDraft={(val) => {
                setHeDraft(val);
                setReadyMap((prev) => ({ ...prev, he: false }));
              }}
              onResetHeDraft={() => {
                setHeDraft(composeHeDraft(decisions, verifiedPriceWan));
                setReadyMap((prev) => ({ ...prev, he: false }));
                showToast('已按当前拍板重置贺旭概算草稿');
              }}
              internalDraft={internalDraft}
              onChangeInternalDraft={(val) => {
                setInternalDraft(val);
                setReadyMap((prev) => ({ ...prev, internal: false }));
              }}
              onResetInternalDraft={() => {
                setInternalDraft(composeInternalDraft(decisions));
                setReadyMap((prev) => ({ ...prev, internal: false }));
                showToast('已重置内部工具组评估草稿');
              }}
              verifiedPriceWan={verifiedPriceWan}
              onChangeVerifiedPrice={handleVerifiedPriceChange}
              qiuGuardrails={qiuGuardrails}
              heGuardrails={heGuardrails}
              internalGuardrails={internalGuardrails}
              crmDiffs={crmDiffs}
              readyMap={readyMap}
              onToggleReady={handleToggleReady}
              onSelectEvidence={handleJumpToEvidence}
              hasApiKey={Boolean(llmConfig.apiKey.trim())}
              isAiRewriting={isAiRewriting}
              aiRewriteError={aiRewriteError}
              onRunAiRewrite={handleRunAiRewrite}
              onOpenByokModal={() => setByokModalOpen(true)}
            />
          </div>
        </div>
      </main>

      <DesignDrawer open={designDrawerOpen} onClose={() => setDesignDrawerOpen(false)} />
      <ByokModal
        open={byokModalOpen}
        onClose={() => setByokModalOpen(false)}
        config={llmConfig}
        onSaveConfig={(cfg) => {
          setLlmConfig(cfg);
          showToast(cfg.apiKey ? '已保存会话 API Key，可在草稿底部发起实时改写' : '已清除 API Key');
        }}
      />
    </div>
  );
}
