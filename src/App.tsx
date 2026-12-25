import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  CalendarClock,
  Check,
  CheckCircle2,
  FolderOpen,
  KeyRound,
  PackagePlus,
  RotateCcw,
  Send,
  Sparkles,
  Zap,
} from 'lucide-react';
import { callOpenAiCompatibleChat, type LlmConfig } from './ai/llmClient';
import { buildDraftPolishPrompt, buildLiveAssistantChatPrompt } from './ai/prompts';
import { ActionCardWidget } from './components/ActionCardWidget';
import { AssistantCaseBubble } from './components/AssistantCaseBubble';
import { BridgeSampleWidget } from './components/BridgeSampleWidget';
import { ByokModal } from './components/ByokModal';
import { DesignDrawer } from './components/DesignDrawer';
import { ForwardedPacketBubble } from './components/ForwardedPacketBubble';
import { RawDossierDrawer } from './components/RawDossierDrawer';
import { ScheduleDrawer } from './components/ScheduleDrawer';
import { SCENE_A_ZHOU_LANDMINES } from './data/sceneA';
import { SCENE_B_HE_LANDMINES } from './data/sceneB';
import { PRODUCT_CONTEXT, QIU_LANDMINE_PRESETS, SCENE_META } from './data/sceneC';
import { CASE_BUNDLES, CASE_ORDER, MASTER_SCHEDULE_ITEMS } from './data/scheduleData';
import { answerSalesQuestionLocally } from './engine/assistantBrain';
import {
  PRICE_SLOT_TOKEN,
  composeBridgeHePrivateQuote,
  composeBridgeSampleCoverNote,
  composeHeReservoirDraft,
  composeQiuDraft,
  composeReservoirInternalDraft,
  composeTangStudentDraft,
  composeWeiEngineeringDraft,
  composeZhouGroupQuoteDraft,
  computeSceneACrmDiffs,
  computeSceneBCrmDiffs,
  computeSceneCCrmDiffs,
  isValidPositivePrice,
} from './engine/draftComposer';
import {
  checkBridgeHeQuoteGuardrails,
  checkBridgeSampleGuardrails,
  checkHeReservoirGuardrails,
  checkQiuGuardrails,
  checkReservoirInternalGuardrails,
  checkTangStudentGuardrails,
  checkWeiEngineeringGuardrails,
  checkZhouQuoteGuardrails,
} from './engine/guardrails';
import type {
  BridgeSampleConfig,
  EvidenceRef,
  ProjectCaseId,
  SourceType,
  TimelineEvent,
} from './types/copilot';

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function nowTimeStr(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function replacePriceTokenPreservingEdits(
  prevDraft: string,
  prevPrice: string,
  nextPrice: string,
): string {
  // 正在敲入小数点过渡态（如 "4."）时暂不替换正文，防止跳动
  if (/^\d+\.$/.test(nextPrice.trim())) {
    return prevDraft;
  }

  const prevValid = isValidPositivePrice(prevPrice) ? prevPrice.trim() : '';
  const nextValid = isValidPositivePrice(nextPrice) ? nextPrice.trim() : '';
  const nextDisplay = nextValid ? `${nextValid} 万元` : PRICE_SLOT_TOKEN;

  if (prevDraft.includes(PRICE_SLOT_TOKEN)) {
    return prevDraft.replace(PRICE_SLOT_TOKEN, nextDisplay);
  }
  if (prevValid) {
    // 匹配最后一处核定金额短语（避免场景 B 中误改开头的“上次电话里聊的 6.8 万”历史背景句）
    const globalPattern = new RegExp(
      `(^|[^\\d.])(${escapeRegExp(prevValid)}\\s*万(?:元)?)(?!\\d)`,
      'g',
    );
    const matches = Array.from(prevDraft.matchAll(globalPattern));
    if (matches.length > 0) {
      const last = matches[matches.length - 1];
      const prefix = last[1] ?? '';
      const token = last[2] ?? '';
      const tokenStart = (last.index ?? 0) + prefix.length;
      return (
        prevDraft.slice(0, tokenStart) +
        nextDisplay +
        prevDraft.slice(tokenStart + token.length)
      );
    }
  }
  return prevDraft;
}

const INITIAL_SCHEDULE_CONFIRMS: Record<string, boolean> = Object.fromEntries(
  MASTER_SCHEDULE_ITEMS.filter((s) => s.defaultConfirmed).map((s) => [s.id, true]),
);

const INITIAL_BRIDGE_CONFIG: BridgeSampleConfig = {
  orientationMode: 'landscape_fixed',
  hideCompanyLogo: true,
  showSampleWatermark: true,
  includeDefectGradeConclusion: false,
};

export default function App() {
  // 对话时间线与材料包投递状态
  const [timeline, setTimeline] = useState<TimelineEvent[]>([]);
  const [droppedCases, setDroppedCases] = useState<ProjectCaseId[]>([]);
  const [processingCase, setProcessingCase] = useState<ProjectCaseId | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [isAnsweringChat, setIsAnsweringChat] = useState(false);

  // 跨案排班确认状态 & CRM 同步状态
  const [confirmedSchedules, setConfirmedSchedules] =
    useState<Record<string, boolean>>(INITIAL_SCHEDULE_CONFIRMS);
  const [crmSyncedMap, setCrmSyncedMap] = useState<Record<ProjectCaseId, boolean>>({
    sceneC: false,
    sceneB: false,
    sceneA: false,
  });

  // 各事项卡办结状态
  const [completedActions, setCompletedActions] = useState<Record<string, boolean>>({});

  /* ---------- 场景 C（砚湖水库）代办状态 ---------- */
  const [cSplitClearing, setCSplitClearing] = useState(true);
  const [cPriceWan, setCPriceWan] = useState('');
  const [cQiuDraft, setCQiuDraft] = useState(() => composeQiuDraft());
  const [cHeDraft, setCHeDraft] = useState(() => composeHeReservoirDraft(true, '', false));
  const [cInternalDraft, setCInternalDraft] = useState(() => composeReservoirInternalDraft(true));

  /* ---------- 场景 B（北洄河桥梁）代办状态 ---------- */
  const [bSampleConfig, setBSampleConfig] = useState<BridgeSampleConfig>(INITIAL_BRIDGE_CONFIG);
  const [bSinglePriceWan, setBSinglePriceWan] = useState('');
  const [bHeQuoteDraft, setBHeQuoteDraft] = useState(() => composeBridgeHePrivateQuote(''));

  /* ---------- 场景 A（湾屿理工）代办状态 ---------- */
  const [aSplitUnit, setASplitUnit] = useState(true);
  const [aUnitPriceWan, setAUnitPriceWan] = useState('');
  const [aWeiDraft, setAWeiDraft] = useState(() => composeWeiEngineeringDraft());
  const [aTangDraft, setATangDraft] = useState(() => composeTangStudentDraft());
  const [aZhouDraft, setAZhouDraft] = useState(() => composeZhouGroupQuoteDraft(true, ''));

  // 原材溯源抽屉（宽屏右侧常驻伴随 / 窄屏底部半屏抽屉）
  const [dossierOpen, setDossierOpen] = useState(false);
  const [dossierCaseId, setDossierCaseId] = useState<ProjectCaseId>('sceneC');
  const [dossierSource, setDossierSource] = useState<SourceType>('transcript');
  const [highlightedTargetId, setHighlightedTargetId] = useState<string | null>(null);
  const [activeEvidence, setActiveEvidence] = useState<EvidenceRef | null>(null);
  const [showResolvedAsr, setShowResolvedAsr] = useState(true);

  // 排班抽屉、设计抽屉、BYOK 弹窗与轻提示
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [designOpen, setDesignOpen] = useState(false);
  const [byokOpen, setByokOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // BYOK 实时大模型配置
  const [llmConfig, setLlmConfig] = useState<LlmConfig>({
    baseUrl: 'https://api.deepseek.com/v1',
    apiKey: '',
    model: 'deepseek-chat',
  });
  const [polishingId, setPolishingId] = useState<string | null>(null);
  const [polishErrors, setPolishErrors] = useState<Record<string, string | null>>({});

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const dropTimersRef = useRef<number[]>([]);
  const droppedSetRef = useRef<Set<ProjectCaseId>>(new Set());

  useEffect(() => {
    return () => {
      dropTimersRef.current.forEach((t) => window.clearTimeout(t));
    };
  }, []);

  const showToast = (msg: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToastMsg(msg);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 2600);
  };

  /* ---------- 实时护栏计算 ---------- */
  const cQiuRules = useMemo(() => checkQiuGuardrails(cQiuDraft), [cQiuDraft]);
  const cHeRules = useMemo(
    () => checkHeReservoirGuardrails(cHeDraft, cPriceWan, cSplitClearing),
    [cHeDraft, cPriceWan, cSplitClearing],
  );
  const cInternalRules = useMemo(
    () => checkReservoirInternalGuardrails(cInternalDraft),
    [cInternalDraft],
  );
  const cCrmDiffs = useMemo(
    () => computeSceneCCrmDiffs(cSplitClearing, cPriceWan),
    [cSplitClearing, cPriceWan],
  );

  const bSampleRules = useMemo(() => checkBridgeSampleGuardrails(bSampleConfig), [bSampleConfig]);
  const bHeQuoteRules = useMemo(
    () => checkBridgeHeQuoteGuardrails(bHeQuoteDraft, bSinglePriceWan),
    [bHeQuoteDraft, bSinglePriceWan],
  );
  const bCoverNote = useMemo(() => composeBridgeSampleCoverNote(bSampleConfig), [bSampleConfig]);
  const bCrmDiffs = useMemo(
    () => computeSceneBCrmDiffs(bSinglePriceWan, bSampleConfig),
    [bSinglePriceWan, bSampleConfig],
  );

  const aWeiRules = useMemo(() => checkWeiEngineeringGuardrails(aWeiDraft), [aWeiDraft]);
  const aTangRules = useMemo(() => checkTangStudentGuardrails(aTangDraft), [aTangDraft]);
  const aZhouRules = useMemo(
    () => checkZhouQuoteGuardrails(aZhouDraft, aSplitUnit, aUnitPriceWan),
    [aZhouDraft, aSplitUnit, aUnitPriceWan],
  );
  const aCrmDiffs = useMemo(
    () => computeSceneACrmDiffs(aSplitUnit, aUnitPriceWan),
    [aSplitUnit, aUnitPriceWan],
  );

  const bridgePdfFixed =
    Boolean(completedActions['b-sample']) && bSampleConfig.orientationMode === 'landscape_fixed';

  // 当北洄河 P07 横版 PDF 办结或撤回时，局部无损同步更新水库发贺旭草稿末尾的跨案回执句
  useEffect(() => {
    const pendingTail = '我已记进北洄河项目，调好 A4 横版后单独发您 PDF。';
    const fixedTail = '我已调成 A4 横版防裁切 PDF，在北洄河项目那边单独发您。';
    setCHeDraft((prev) =>
      bridgePdfFixed ? prev.replace(pendingTail, fixedTail) : prev.replace(fixedTail, pendingTail),
    );
  }, [bridgePdfFixed]);

  // 统计各案件剩余待办数
  const getCaseProgress = (cid: ProjectCaseId) => {
    const keys =
      cid === 'sceneC'
        ? ['c-qiu', 'c-he', 'c-internal']
        : cid === 'sceneB'
          ? ['b-sample', 'b-he-quote']
          : ['a-wei', 'a-tang', 'a-zhou'];
    const done = keys.filter((k) => completedActions[k]).length;
    return { done, total: keys.length };
  };

  /* ---------- 核心动作：把现场材料包甩给小汐（防快速双击重入） ---------- */
  const handleDropCasePacket = (caseId: ProjectCaseId) => {
    if (droppedSetRef.current.has(caseId)) {
      document.getElementById(`case-block-${caseId}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
      return;
    }

    droppedSetRef.current.add(caseId);
    const ts = nowTimeStr();
    setDroppedCases((prev) => [...prev, caseId]);
    setTimeline((prev) => [
      ...prev,
      { id: `drop-${caseId}-${Date.now()}`, kind: 'packet_dropped', caseId, timestamp: ts },
    ]);
    setProcessingCase(caseId);

    window.requestAnimationFrame(() => {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    });

    const timer = window.setTimeout(() => {
      setProcessingCase((curr) => (curr === caseId ? null : curr));
      setTimeline((prev) => [
        ...prev,
        {
          id: `proc-${caseId}-${Date.now()}`,
          kind: 'assistant_processed',
          caseId,
          timestamp: nowTimeStr(),
        },
      ]);
      window.requestAnimationFrame(() => {
        document.getElementById(`case-block-${caseId}`)?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      });
    }, 520);
    dropTimersRef.current.push(timer);
  };

  const handleDropAllRemaining = () => {
    const remaining = CASE_ORDER.filter((c) => !droppedSetRef.current.has(c));
    if (remaining.length === 0) return;
    remaining.forEach((c) => droppedSetRef.current.add(c));
    const ts = nowTimeStr();
    setDroppedCases((prev) => [...prev, ...remaining]);
    setTimeline((prev) => [
      ...prev,
      ...remaining.map((cid) => ({
        id: `drop-${cid}-${Date.now()}-${cid}`,
        kind: 'packet_dropped' as const,
        caseId: cid,
        timestamp: ts,
      })),
    ]);
    setProcessingCase(remaining[0]);

    const timer = window.setTimeout(() => {
      setProcessingCase(null);
      setTimeline((prev) => [
        ...prev,
        ...remaining.map((cid) => ({
          id: `proc-${cid}-${Date.now()}-${cid}`,
          kind: 'assistant_processed' as const,
          caseId: cid,
          timestamp: nowTimeStr(),
        })),
      ]);
      showToast(`小汐已一次消化全部 ${remaining.length} 场现场材料并统合排班表`);
    }, 620);
    dropTimersRef.current.push(timer);
  };

  /* ---------- 原文证据定位（手机弹出半屏抽屉 / 电脑滑出右侧栏） ---------- */
  const handleSelectEvidence = (ev: EvidenceRef) => {
    setDossierCaseId(ev.caseId);
    setDossierSource(ev.source);
    setActiveEvidence(ev);
    setHighlightedTargetId(null);
    setDossierOpen(true);
    window.requestAnimationFrame(() => {
      setHighlightedTargetId(ev.targetId);
    });
  };

  const handleInspectPacketAttachment = (caseId: ProjectCaseId, source: SourceType) => {
    setDossierCaseId(caseId);
    setDossierSource(source);
    setActiveEvidence(null);
    setHighlightedTargetId(null);
    setDossierOpen(true);
  };

  /* ---------- 事项复制并办结（支持随时撤回） ---------- */
  const handleToggleActionComplete = async (actionId: string, copyText?: string) => {
    const next = !completedActions[actionId];
    setCompletedActions((prev) => ({ ...prev, [actionId]: next }));
    if (next) {
      let copied = false;
      if (copyText && navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(copyText);
          copied = true;
        } catch {
          copied = false;
        }
      }
      showToast(
        copied
          ? '已复制内容到剪贴板并标记办结'
          : '已标记事项办结（可随时点撤回继续修改）',
      );
    } else {
      showToast('已撤回办结标记，可继续调整');
    }
  };

  /* ---------- 价格槽合法十进制输入与局部替换 ---------- */
  const handleUpdateCPrice = (raw: string) => {
    const clean = raw.replace(/[^\d.]/g, '');
    if (!/^\d*\.?\d{0,2}$/.test(clean)) return;
    setCHeDraft((prev) => replacePriceTokenPreservingEdits(prev, cPriceWan, clean));
    setCPriceWan(clean);
    setCompletedActions((prev) => ({ ...prev, 'c-he': false }));
  };

  const handleUpdateBPrice = (raw: string) => {
    const clean = raw.replace(/[^\d.]/g, '');
    if (!/^\d*\.?\d{0,2}$/.test(clean)) return;
    setBHeQuoteDraft((prev) => replacePriceTokenPreservingEdits(prev, bSinglePriceWan, clean));
    setBSinglePriceWan(clean);
    setCompletedActions((prev) => ({ ...prev, 'b-he-quote': false }));
  };

  const handleUpdateAPrice = (raw: string) => {
    const clean = raw.replace(/[^\d.]/g, '');
    if (!/^\d*\.?\d{0,2}$/.test(clean)) return;
    setAZhouDraft((prev) => replacePriceTokenPreservingEdits(prev, aUnitPriceWan, clean));
    setAUnitPriceWan(clean);
    setCompletedActions((prev) => ({ ...prev, 'a-zhou': false }));
  };

  /* ---------- 自由提问与快捷追问 ---------- */
  const handleSendQuestion = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || isAnsweringChat) return;
    setChatInput('');

    setTimeline((prev) => [
      ...prev,
      { id: `q-${Date.now()}`, kind: 'user_question', text: trimmed, timestamp: nowTimeStr() },
    ]);
    window.requestAnimationFrame(() => {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    });

    // 若配置了 BYOK API Key，优先调用真实大模型；否则走 0ms 本地跨案语义检索引擎并附原文锚点
    if (llmConfig.apiKey.trim()) {
      setIsAnsweringChat(true);
      try {
        const promptPair = buildLiveAssistantChatPrompt(trimmed);
        const answer = await callOpenAiCompatibleChat({
          config: llmConfig,
          system: promptPair.system,
          user: promptPair.user,
        });
        const localFallback = answerSalesQuestionLocally(trimmed, droppedCases);
        setTimeline((prev) => [
          ...prev,
          {
            id: `ans-${Date.now()}`,
            kind: 'assistant_answer',
            text: answer,
            timestamp: nowTimeStr(),
            evidences: localFallback.evidences,
          },
        ]);
      } catch {
        const localAns = answerSalesQuestionLocally(trimmed, droppedCases);
        setTimeline((prev) => [
          ...prev,
          {
            id: `ans-${Date.now()}`,
            kind: 'assistant_answer',
            text: localAns.text,
            timestamp: nowTimeStr(),
            evidences: localAns.evidences,
            suggestDropCaseId: localAns.suggestDropCaseId,
          },
        ]);
      } finally {
        setIsAnsweringChat(false);
        window.requestAnimationFrame(() => {
          chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
        });
      }
      return;
    }

    const localAns = answerSalesQuestionLocally(trimmed, droppedCases);
    setTimeline((prev) => [
      ...prev,
      {
        id: `ans-${Date.now()}`,
        kind: 'assistant_answer',
        text: localAns.text,
        timestamp: nowTimeStr(),
        evidences: localAns.evidences,
        suggestDropCaseId: localAns.suggestDropCaseId,
      },
    ]);
    window.requestAnimationFrame(() => {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    });
  };

  /* ---------- BYOK 单卡片话术润色 ---------- */
  const handlePolishCard = async (params: {
    cardId: string;
    recipientDesc: string;
    hardRulesDesc: string;
    currentDraft: string;
    instruction: string;
    verifiedPriceWan?: string;
    applyDraft: (next: string) => void;
  }) => {
    setPolishingId(params.cardId);
    setPolishErrors((prev) => ({ ...prev, [params.cardId]: null }));
    try {
      const promptPair = buildDraftPolishPrompt(params);
      const nextText = await callOpenAiCompatibleChat({
        config: llmConfig,
        system: promptPair.system,
        user: promptPair.user,
      });
      params.applyDraft(nextText);
      setCompletedActions((prev) => ({ ...prev, [params.cardId]: false }));
      showToast('小汐已按你的要求改写草稿，并自动完成红线复检');
    } catch (err) {
      setPolishErrors((prev) => ({
        ...prev,
        [params.cardId]: err instanceof Error ? err.message : '微调请求失败',
      }));
    } finally {
      setPolishingId(null);
    }
  };

  /* ---------- 一键重置 ---------- */
  const handleResetAll = () => {
    dropTimersRef.current.forEach((t) => window.clearTimeout(t));
    dropTimersRef.current = [];
    droppedSetRef.current.clear();
    setTimeline([]);
    setDroppedCases([]);
    setProcessingCase(null);
    setConfirmedSchedules(INITIAL_SCHEDULE_CONFIRMS);
    setCrmSyncedMap({ sceneC: false, sceneB: false, sceneA: false });
    setCompletedActions({});
    setCSplitClearing(true);
    setCPriceWan('');
    setCQiuDraft(composeQiuDraft());
    setCHeDraft(composeHeReservoirDraft(true, '', false));
    setCInternalDraft(composeReservoirInternalDraft(true));
    setBSampleConfig(INITIAL_BRIDGE_CONFIG);
    setBSinglePriceWan('');
    setBHeQuoteDraft(composeBridgeHePrivateQuote(''));
    setASplitUnit(true);
    setAUnitPriceWan('');
    setAWeiDraft(composeWeiEngineeringDraft());
    setATangDraft(composeTangStudentDraft());
    setAZhouDraft(composeZhouGroupQuoteDraft(true, ''));
    setDossierOpen(false);
    setActiveEvidence(null);
    setHighlightedTargetId(null);
    setPolishErrors({});
    showToast('已重置回初始状态，可重新体验把现场材料甩给小汐处理');
  };

  const remainingCases = CASE_ORDER.filter((c) => !droppedCases.includes(c));
  const latestCase = droppedCases[droppedCases.length - 1];
  const activeQuickPrompts = latestCase
    ? CASE_BUNDLES[latestCase].quickPrompts
    : [
        '这周我有哪些外勤不用跑了？',
        '望桐桥 P07 表打印缺哪一列？',
        '为什么不能给周老师直接开 48 万整单？',
      ];

  const renderCaseActionCards = (cid: ProjectCaseId) => {
    if (cid === 'sceneC') {
      return (
        <>
          <ActionCardWidget
            id="c-qiu"
            recipientBadge="待发 1 · 业主邱主任（砚湖水库）"
            title="《需配合调阅局部资料及现场人员清单》"
            deadline="明日 12/23 周三下午前"
            draft={cQiuDraft}
            onChangeDraft={(v) => {
              setCQiuDraft(v);
              setCompletedActions((p) => ({ ...p, 'c-qiu': false }));
            }}
            onResetDraft={() => {
              setCQiuDraft(composeQiuDraft());
              setCompletedActions((p) => ({ ...p, 'c-qiu': false }));
            }}
            guardrails={cQiuRules}
            landmines={QIU_LANDMINE_PRESETS}
            completed={Boolean(completedActions['c-qiu'])}
            onToggleComplete={(txt) => void handleToggleActionComplete('c-qiu', txt)}
            primaryActionLabel="复制发给邱主任 · 办结"
            onSelectEvidence={handleSelectEvidence}
            hasApiKey={Boolean(llmConfig.apiKey.trim())}
            isPolishing={polishingId === 'c-qiu'}
            polishError={polishErrors['c-qiu']}
            onPolishWithAi={(inst) =>
              handlePolishCard({
                cardId: 'c-qiu',
                recipientDesc: '水库运行中心邱主任（体制内业主）',
                hardRulesDesc: '严禁提公司介绍/产品彩页、严禁出现任何价格预算字眼、严禁要求外发资料室整套旧片或全套图纸',
                currentDraft: cQiuDraft,
                instruction: inst,
                applyDraft: setCQiuDraft,
              })
            }
            onOpenByokModal={() => setByokOpen(true)}
          />

          <ActionCardWidget
            id="c-he"
            recipientBadge="待发 2 · 代理贺旭（沅砺工程）"
            title="《砚湖一期坝检概算（清杂留空拒保）& 维修框架清单核实》"
            deadline="12/25 周五 12:00 前"
            draft={cHeDraft}
            onChangeDraft={(v) => {
              setCHeDraft(v);
              setCompletedActions((p) => ({ ...p, 'c-he': false }));
            }}
            onResetDraft={() => {
              setCHeDraft(composeHeReservoirDraft(cSplitClearing, cPriceWan, bridgePdfFixed));
              setCompletedActions((p) => ({ ...p, 'c-he': false }));
            }}
            guardrails={cHeRules}
            strategyOptions={[
              {
                label: '推荐：只报坝检 · 清杂留空拒保',
                active: cSplitClearing,
                onClick: () => {
                  if (cSplitClearing) return;
                  setCSplitClearing(true);
                  setCHeDraft(composeHeReservoirDraft(true, cPriceWan, bridgePdfFixed));
                  setCInternalDraft(composeReservoirInternalDraft(true));
                  setCompletedActions((p) => ({ ...p, 'c-he': false }));
                },
              },
              {
                label: '试选高危：合并打包试抓',
                active: !cSplitClearing,
                risky: true,
                onClick: () => {
                  if (!cSplitClearing) return;
                  setCSplitClearing(false);
                  setCHeDraft(composeHeReservoirDraft(false, cPriceWan, bridgePdfFixed));
                  setCInternalDraft(composeReservoirInternalDraft(false));
                  setCompletedActions((p) => ({ ...p, 'c-he': false }));
                },
              },
            ]}
            priceSlot={{
              label: '一期坝检核定价：',
              value: cPriceWan,
              placeholder: '如 4.8',
              quickFillLabel: '填入商务闫姐核定价 4.8 万',
              quickFillValue: '4.8',
              onChange: handleUpdateCPrice,
            }}
            completed={Boolean(completedActions['c-he'])}
            onToggleComplete={(txt) => void handleToggleActionComplete('c-he', txt)}
            primaryActionLabel="复制发给贺旭 · 办结"
            onSelectEvidence={handleSelectEvidence}
            hasApiKey={Boolean(llmConfig.apiKey.trim())}
            isPolishing={polishingId === 'c-he'}
            polishError={polishErrors['c-he']}
            onPolishWithAi={(inst) =>
              handlePolishCard({
                cardId: 'c-he',
                recipientDesc: '代理商沅砺工程贺旭',
                hardRulesDesc: '清杂必须暂空拒保，且必须保留维修框架适用清单核实追问',
                currentDraft: cHeDraft,
                instruction: inst,
                verifiedPriceWan: cPriceWan,
                applyDraft: setCHeDraft,
              })
            }
            onOpenByokModal={() => setByokOpen(true)}
          />

          <ActionCardWidget
            id="c-internal"
            recipientBadge="待发 3 · 内部工具研发组"
            title="《S2 小机械爪对拦污栅大型缠绕物边界评估 & 漏问水深补齐单》"
            deadline="今日发起内部评估"
            draft={cInternalDraft}
            onChangeDraft={(v) => {
              setCInternalDraft(v);
              setCompletedActions((p) => ({ ...p, 'c-internal': false }));
            }}
            onResetDraft={() => {
              setCInternalDraft(composeReservoirInternalDraft(cSplitClearing));
              setCompletedActions((p) => ({ ...p, 'c-internal': false }));
            }}
            guardrails={cInternalRules}
            completed={Boolean(completedActions['c-internal'])}
            onToggleComplete={(txt) => {
              setConfirmedSchedules((p) => ({ ...p, 'sch-c-post-newyear': true }));
              void handleToggleActionComplete('c-internal', txt);
            }}
            primaryActionLabel="复制并提报研发组"
            onSelectEvidence={handleSelectEvidence}
            hasApiKey={Boolean(llmConfig.apiKey.trim())}
            onOpenByokModal={() => setByokOpen(true)}
          />
        </>
      );
    }

    if (cid === 'sceneB') {
      return (
        <>
          <BridgeSampleWidget
            config={bSampleConfig}
            onChangeConfig={(cfg) => {
              setBSampleConfig(cfg);
              setCompletedActions((p) => ({ ...p, 'b-sample': false }));
            }}
            guardrails={bSampleRules}
            coverNote={bCoverNote}
            completed={Boolean(completedActions['b-sample'])}
            onToggleComplete={(txt) => void handleToggleActionComplete('b-sample', txt)}
            onSelectEvidence={handleSelectEvidence}
          />

          <ActionCardWidget
            id="b-he-quote"
            recipientBadge="私发代理贺旭 · 与袁工例会材料严格隔离"
            title="《望桐桥单座含差旅重算价 & 沅砺抬头 S2 整机自购报价沟通》"
            deadline="今晚单独私发贺旭"
            draft={bHeQuoteDraft}
            onChangeDraft={(v) => {
              setBHeQuoteDraft(v);
              setCompletedActions((p) => ({ ...p, 'b-he-quote': false }));
            }}
            onResetDraft={() => {
              setBHeQuoteDraft(composeBridgeHePrivateQuote(bSinglePriceWan));
              setCompletedActions((p) => ({ ...p, 'b-he-quote': false }));
            }}
            guardrails={bHeQuoteRules}
            landmines={SCENE_B_HE_LANDMINES}
            priceSlot={{
              label: '望桐单桥核定价：',
              value: bSinglePriceWan,
              placeholder: '如 3.8',
              quickFillLabel: '填入闫姐单桥含差旅核定价 3.8 万',
              quickFillValue: '3.8',
              onChange: handleUpdateBPrice,
            }}
            completed={Boolean(completedActions['b-he-quote'])}
            onToggleComplete={(txt) => void handleToggleActionComplete('b-he-quote', txt)}
            primaryActionLabel="单独复制发贺旭 · 办结"
            onSelectEvidence={handleSelectEvidence}
            hasApiKey={Boolean(llmConfig.apiKey.trim())}
            onOpenByokModal={() => setByokOpen(true)}
          />
        </>
      );
    }

    return (
      <>
        <ActionCardWidget
          id="a-wei"
          recipientBadge="待发 1 · 内部工程团队魏巍"
          title="《转译多传感器同步实验需求：调双固件采集端时间戳 & 25fps 无烧字原片 + 锁 12/28 借测档期》"
          deadline="今日转交（保周五午饭前出样）"
          draft={aWeiDraft}
          onChangeDraft={(v) => {
            setAWeiDraft(v);
            setCompletedActions((p) => ({ ...p, 'a-wei': false }));
          }}
          onResetDraft={() => {
            setAWeiDraft(composeWeiEngineeringDraft());
            setCompletedActions((p) => ({ ...p, 'a-wei': false }));
          }}
          guardrails={aWeiRules}
          completed={Boolean(completedActions['a-wei'])}
          onToggleComplete={(txt) => {
            setConfirmedSchedules((p) => ({ ...p, 'sch-a-loaner-1228': true }));
            void handleToggleActionComplete('a-wei', txt);
          }}
          primaryActionLabel="复制发给魏巍并锁借测排班"
          onSelectEvidence={handleSelectEvidence}
          hasApiKey={Boolean(llmConfig.apiKey.trim())}
          onOpenByokModal={() => setByokOpen(true)}
        />

        <ActionCardWidget
          id="a-tang"
          recipientBadge="待发 2 · 博士生唐沐（湾屿理工）"
          title="《Python 时间戳样数据先行验证 & 12/28 那周水池借测排期确认》"
          deadline="周五午饭前兑现"
          draft={aTangDraft}
          onChangeDraft={(v) => {
            setATangDraft(v);
            setCompletedActions((p) => ({ ...p, 'a-tang': false }));
          }}
          onResetDraft={() => {
            setATangDraft(composeTangStudentDraft());
            setCompletedActions((p) => ({ ...p, 'a-tang': false }));
          }}
          guardrails={aTangRules}
          completed={Boolean(completedActions['a-tang'])}
          onToggleComplete={(txt) => void handleToggleActionComplete('a-tang', txt)}
          primaryActionLabel="复制发给唐沐 · 办结"
          onSelectEvidence={handleSelectEvidence}
          hasApiKey={Boolean(llmConfig.apiKey.trim())}
          onOpenByokModal={() => setByokOpen(true)}
        />

        <ActionCardWidget
          id="a-zhou"
          recipientBadge="待发 3 · 发课题组微信群（周岚老师）"
          title="《汐眼 S2 科研配置拆分报价（1 套主报 + 二号机单列选配 · 未加密直传）》"
          deadline="核定单价后发群里"
          draft={aZhouDraft}
          onChangeDraft={(v) => {
            setAZhouDraft(v);
            setCompletedActions((p) => ({ ...p, 'a-zhou': false }));
          }}
          onResetDraft={() => {
            setAZhouDraft(composeZhouGroupQuoteDraft(aSplitUnit, aUnitPriceWan));
            setCompletedActions((p) => ({ ...p, 'a-zhou': false }));
          }}
          guardrails={aZhouRules}
          landmines={SCENE_A_ZHOU_LANDMINES}
          strategyOptions={[
            {
              label: '推荐：1套主报 + 二号机选配（避单一来源）',
              active: aSplitUnit,
              onClick: () => {
                if (aSplitUnit) return;
                setASplitUnit(true);
                setAZhouDraft(composeZhouGroupQuoteDraft(true, aUnitPriceWan));
                setCompletedActions((p) => ({ ...p, 'a-zhou': false }));
              },
            },
            {
              label: '试选踩雷：直开 48 万双机总价单',
              active: !aSplitUnit,
              risky: true,
              onClick: () => {
                if (!aSplitUnit) return;
                setASplitUnit(false);
                setAZhouDraft(composeZhouGroupQuoteDraft(false, aUnitPriceWan));
                setCompletedActions((p) => ({ ...p, 'a-zhou': false }));
              },
            },
          ]}
          priceSlot={
            aSplitUnit
              ? {
                  label: '1套科研包核定价：',
                  value: aUnitPriceWan,
                  placeholder: '如 19.8',
                  quickFillLabel: '填入单套科研标准包价 19.8 万',
                  quickFillValue: '19.8',
                  onChange: handleUpdateAPrice,
                }
              : undefined
          }
          completed={Boolean(completedActions['a-zhou'])}
          onToggleComplete={(txt) => void handleToggleActionComplete('a-zhou', txt)}
          primaryActionLabel="复制发课题群 · 办结"
          onSelectEvidence={handleSelectEvidence}
          hasApiKey={Boolean(llmConfig.apiKey.trim())}
          onOpenByokModal={() => setByokOpen(true)}
        />
      </>
    );
  };

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#F4F6F9] text-slate-900">
      {/* 顶部轻量导航栏（兼顾 375px 手机单手与电脑全局操作，防止窄屏挤破高度） */}
      <header className="z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-slate-200/85 bg-white/95 px-3 backdrop-blur sm:px-5">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 to-sky-700 text-white shadow-sm">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-sm font-bold text-slate-900 sm:text-[15px]">
                小汐 · 沧汀 AI 销售秘书
              </h1>
              <span className="hidden shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200 sm:inline">
                在线代办
              </span>
            </div>
            <p className="truncate text-[11px] text-slate-500">
              {SCENE_META.salesOwner}的工作窗 · {SCENE_META.workbenchTime}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <button
            type="button"
            onClick={() => setScheduleOpen(true)}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50/80 px-2.5 py-1.5 text-xs font-semibold text-indigo-900 transition-colors hover:bg-indigo-100"
          >
            <CalendarClock className="h-3.5 w-3.5 text-indigo-600" />
            <span>排班</span>
            <span className="rounded-full bg-indigo-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
              {MASTER_SCHEDULE_ITEMS.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setDossierOpen((v) => !v)}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              dossierOpen
                ? 'border-sky-400 bg-sky-50 text-sky-900'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <FolderOpen className="h-3.5 w-3.5 text-sky-600" />
            <span className="hidden sm:inline">原材档案</span>
          </button>

          <button
            type="button"
            onClick={() => setByokOpen(true)}
            title="查看抽取 Prompt 或配置自带 API Key"
            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <KeyRound className="h-3.5 w-3.5 text-sky-600" />
            <span className="hidden md:inline">
              {llmConfig.apiKey ? '实时AI已连' : 'Prompt/Key'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setDesignOpen(true)}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <BookOpen className="h-3.5 w-3.5 text-slate-500" />
            <span className="hidden sm:inline">设计说明</span>
          </button>

          {timeline.length > 0 && (
            <button
              type="button"
              onClick={handleResetAll}
              title="重置全部对话与待办状态"
              className="inline-flex min-h-[36px] items-center rounded-xl border border-slate-200 bg-white p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </header>

      {/* 主工作区：桌面左栏（三案材料包与排班脉冲） + 中间秘书对话流 + 右侧按需伴随原材栏 */}
      <div className="flex min-h-0 flex-1">
        {/* 电脑端左侧栏（lg >= 1024px 显示） */}
        <aside className="hidden w-[280px] shrink-0 flex-col justify-between border-r border-slate-200/85 bg-white p-3.5 lg:flex">
          <div className="space-y-4 overflow-y-auto">
            <div>
              <div className="flex items-center justify-between px-1">
                <span className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                  手头三次拜访材料包
                </span>
                {remainingCases.length > 1 && (
                  <button
                    type="button"
                    onClick={handleDropAllRemaining}
                    className="text-[11px] font-semibold text-sky-700 hover:underline"
                  >
                    全部交给小汐
                  </button>
                )}
              </div>

              <div className="mt-2 space-y-1.5">
                {CASE_ORDER.map((cid) => {
                  const b = CASE_BUNDLES[cid];
                  const isDropped = droppedCases.includes(cid);
                  const prog = getCaseProgress(cid);
                  const allDone = isDropped && prog.done === prog.total;

                  return (
                    <button
                      key={cid}
                      type="button"
                      onClick={() => handleDropCasePacket(cid)}
                      className={`flex w-full flex-col items-start rounded-2xl border p-3 text-left transition-all ${
                        isDropped
                          ? 'border-slate-200 bg-slate-50/70 hover:bg-slate-100/80'
                          : 'border-sky-200/90 bg-sky-50/45 shadow-sm hover:border-sky-400 hover:bg-sky-50'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-1">
                        <span className="text-xs font-bold text-slate-900">
                          {b.avatarEmoji} {b.shortTitle}
                        </span>
                        {!isDropped ? (
                          <span className="rounded-full bg-sky-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                            发给小汐
                          </span>
                        ) : allDone ? (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                            <Check className="h-2.5 w-2.5" />
                            已办结
                          </span>
                        ) : (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                            待办 {prog.total - prog.done}
                          </span>
                        )}
                      </div>
                      <span className="mt-0.5 text-[11px] text-slate-500">
                        {b.projectCode} · {b.visitDateLabel}
                      </span>
                      <span className="mt-1 line-clamp-1 text-[10.5px] text-slate-500">
                        {b.packetTraySubtitle}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 左侧排班与免跑速览卡 */}
            <div className="rounded-2xl border border-indigo-100 bg-indigo-50/45 p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-indigo-950">🗓️ 排班与样机提醒</span>
                <button
                  type="button"
                  onClick={() => setScheduleOpen(true)}
                  className="text-[11px] font-semibold text-indigo-700 hover:underline"
                >
                  展开全部 →
                </button>
              </div>
              <ul className="mt-2 space-y-1.5 text-[11.5px] text-slate-700">
                <li className="flex items-start gap-1.5">
                  <span className="mt-0.5 text-emerald-600">✓</span>
                  <span>
                    <strong>周四上午免跑：</strong>砚湖水库交接班短会不用去
                  </span>
                </li>
                <li className="flex items-start gap-1.5">
                  <span className="mt-0.5 text-indigo-600">•</span>
                  <span>
                    <strong>跨案急活：</strong>望桐桥 P07 表缺第 7 列{' '}
                    {bridgePdfFixed ? '(已修好)' : '(待导出)'}
                  </span>
                </li>
                <li className="flex items-start gap-1.5">
                  <span className="mt-0.5 text-sky-600">•</span>
                  <span>
                    <strong>样机锁档：</strong>12/28 那周湾屿理工水池借测
                  </span>
                </li>
              </ul>
            </div>
          </div>

          <div className="border-t border-slate-100 pt-2.5 text-[11px] text-slate-400">
            主打产品：{PRODUCT_CONTEXT.productName}（{PRODUCT_CONTEXT.productCategory}）
          </div>
        </aside>

        {/* 中栏：核心对话流 + 底部快捷甩包与提问栏 */}
        <main className="flex min-w-0 flex-1 flex-col">
          {/* 对话消息滚动区 */}
          <div className="flex-1 overflow-y-auto px-3.5 py-5 sm:px-6">
            <div className="mx-auto max-w-[760px] space-y-6">
              {/* 首条欢迎气泡：直接让林可把现场乱麻丢进来 */}
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 to-sky-700 text-white shadow-sm">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1 rounded-2xl rounded-tl-md border border-slate-200/90 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.03)] sm:p-5">
                  <p className="text-[14.5px] leading-relaxed text-slate-800">
                    林可，这周你连跑了<strong>砚湖水库、北洄河桥梁、湾屿理工</strong>三个现场，手机里攒了不少录音、便签、微信和表格吧？
                    <br />
                    <span className="text-slate-600">
                      不用自己逐字翻录音和对旧账了——直接把下面手头的现场材料包甩给我，我自动帮你<strong>核清原卡偏差、排好免跑日程与工程样机档期</strong>，并把<strong>排好雷的回复和表格</strong>递到你手上：
                    </span>
                  </p>

                  {/* 3 个现场材料包一键投递卡片（手机与电脑点按都极其舒适） */}
                  <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
                    {CASE_ORDER.map((cid) => {
                      const b = CASE_BUNDLES[cid];
                      const isDropped = droppedCases.includes(cid);
                      return (
                        <button
                          key={cid}
                          type="button"
                          onClick={() => handleDropCasePacket(cid)}
                          className={`group flex flex-col justify-between rounded-2xl border p-3.5 text-left transition-all active:scale-[0.985] ${
                            isDropped
                              ? 'border-emerald-200 bg-emerald-50/45'
                              : 'border-slate-200/90 bg-slate-50/70 hover:border-sky-400 hover:bg-sky-50/60 hover:shadow-sm'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between">
                              <span className="text-lg">{b.avatarEmoji}</span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                                  isDropped
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-sky-100 text-sky-800 group-hover:bg-sky-600 group-hover:text-white'
                                }`}
                              >
                                {isDropped ? '✓ 已发给小汐' : '发给小汐 →'}
                              </span>
                            </div>
                            <p className="mt-2 text-xs font-bold text-slate-900">{b.shortTitle}</p>
                            <p className="mt-0.5 text-[11px] text-slate-500">{b.visitDateLabel}</p>
                          </div>
                          <p className="mt-2 line-clamp-2 text-[11px] leading-snug text-slate-600">
                            {b.packetTraySubtitle}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  {remainingCases.length > 1 && (
                    <button
                      type="button"
                      onClick={handleDropAllRemaining}
                      className="mt-3 inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition-all hover:bg-slate-800 active:scale-[0.99]"
                    >
                      <Zap className="h-3.5 w-3.5 text-amber-300" />
                      一键把 {remainingCases.length} 场现场积压材料全部甩给小汐统合处理
                    </button>
                  )}
                </div>
              </div>

              {/* 动态时间线事件流（林可甩出的材料包 + 小汐自动办妥卡片 + 追问对话） */}
              {timeline.map((ev) => {
                if (ev.kind === 'packet_dropped') {
                  return (
                    <ForwardedPacketBubble
                      key={ev.id}
                      caseId={ev.caseId}
                      timestamp={ev.timestamp}
                      onInspectSource={handleInspectPacketAttachment}
                    />
                  );
                }

                if (ev.kind === 'assistant_processed') {
                  const diffs =
                    ev.caseId === 'sceneC'
                      ? cCrmDiffs
                      : ev.caseId === 'sceneB'
                        ? bCrmDiffs
                        : aCrmDiffs;

                  return (
                    <div key={ev.id} id={`case-block-${ev.caseId}`} className="scroll-mt-4">
                      <AssistantCaseBubble
                        caseId={ev.caseId}
                        crmDiffs={diffs}
                        crmSynced={crmSyncedMap[ev.caseId]}
                        onToggleCrmSync={() => {
                          const next = !crmSyncedMap[ev.caseId];
                          setCrmSyncedMap((p) => ({ ...p, [ev.caseId]: next }));
                          showToast(
                            next
                              ? `已模拟更新 ${CASE_BUNDLES[ev.caseId].projectCode} 系统项目卡`
                              : '已撤回项目卡更新状态',
                          );
                        }}
                        confirmedSchedules={confirmedSchedules}
                        onToggleScheduleConfirm={(sid) => {
                          const next = !confirmedSchedules[sid];
                          setConfirmedSchedules((p) => ({ ...p, [sid]: next }));
                          showToast(next ? '已确认并同步至排班表' : '已取消排班确认');
                        }}
                        onJumpToCase={(targetCid) => handleDropCasePacket(targetCid)}
                        onSelectEvidence={handleSelectEvidence}
                      >
                        {renderCaseActionCards(ev.caseId)}
                      </AssistantCaseBubble>
                    </div>
                  );
                }

                if (ev.kind === 'user_question') {
                  return (
                    <div key={ev.id} className="flex justify-end">
                      <div className="max-w-lg rounded-2xl rounded-tr-md bg-sky-600 px-4 py-2.5 text-[14px] leading-relaxed text-white shadow-sm">
                        {ev.text}
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={ev.id} className="flex items-start gap-3">
                    <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 to-sky-700 text-white shadow-sm">
                      <Sparkles className="h-4 w-4" />
                    </div>
                    <div className="max-w-2xl rounded-2xl rounded-tl-md border border-slate-200/90 bg-white p-4 text-[14px] leading-relaxed text-slate-800 shadow-sm">
                      <p className="whitespace-pre-wrap">
                        {ev.text.split('**').map((part, idx) =>
                          idx % 2 === 1 ? (
                            <strong key={idx} className="font-semibold text-slate-950">
                              {part}
                            </strong>
                          ) : (
                            <span key={idx}>{part}</span>
                          ),
                        )}
                      </p>

                      {ev.evidences && ev.evidences.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2">
                          <span className="text-[11px] text-slate-400">原文出处：</span>
                          {ev.evidences.map((ref) => (
                            <button
                              key={ref.id}
                              type="button"
                              onClick={() => handleSelectEvidence(ref)}
                              className="inline-flex items-center gap-0.5 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-800"
                            >
                              {ref.label}
                              <ArrowUpRight className="h-2.5 w-2.5" />
                            </button>
                          ))}
                        </div>
                      )}

                      {ev.suggestDropCaseId && !droppedCases.includes(ev.suggestDropCaseId) && (
                        <button
                          type="button"
                          onClick={() => handleDropCasePacket(ev.suggestDropCaseId!)}
                          className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
                        >
                          <PackagePlus className="h-3.5 w-3.5" />
                          顺手把「{CASE_BUNDLES[ev.suggestDropCaseId].shortTitle}」材料包也交给小汐办完
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* 正在自动处理轻动画反馈 */}
              {(processingCase || isAnsweringChat) && (
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-sky-600 text-white">
                    <Sparkles className="h-4 w-4 animate-pulse" />
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-600 shadow-sm">
                    {processingCase
                      ? `小汐正在解析「${CASE_BUNDLES[processingCase].shortTitle}」录音说话人、核对旧项目卡并排雷代拟待办…`
                      : '小汐正在检索三场拜访记录…'}
                  </div>
                </div>
              )}

              <div ref={chatEndRef} className="h-2" />
            </div>
          </div>

          {/* 底部大拇指友好操作坞（适配移动端底部安全区） */}
          <div className="shrink-0 border-t border-slate-200/85 bg-white/95 px-3.5 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:px-6">
            <div className="mx-auto max-w-[760px] space-y-2">
              {/* 横向顺滑滚动的快捷胶囊条 */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {remainingCases.map((cid) => {
                  const b = CASE_BUNDLES[cid];
                  return (
                    <button
                      key={cid}
                      type="button"
                      onClick={() => handleDropCasePacket(cid)}
                      className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-full border border-sky-300 bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-900 transition-colors hover:bg-sky-100"
                    >
                      <PackagePlus className="h-3.5 w-3.5 text-sky-600" />
                      甩入{b.shortTitle}包
                    </button>
                  );
                })}

                {activeQuickPrompts.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void handleSendQuestion(q)}
                    className="min-h-[32px] shrink-0 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100"
                  >
                    {q}
                  </button>
                ))}
              </div>

              {/* 聊天输入框 */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSendQuestion(chatInput);
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="直接问小汐任何项目细节、排班冲突（如：周四水库开会要去吗？望桐桥缺哪一列？）…"
                  aria-label="向小汐提问或发送指令"
                  className="min-h-[42px] flex-1 rounded-2xl border border-slate-300 bg-slate-50/70 px-4 py-2 text-[13.5px] text-slate-900 outline-none transition-colors focus:border-sky-500 focus:bg-white focus:ring-1 focus:ring-sky-500"
                />
                <button
                  type="submit"
                  disabled={!chatInput.trim() || isAnsweringChat}
                  aria-label="发送消息"
                  className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-2xl bg-sky-600 text-white shadow-sm transition-all hover:bg-sky-700 active:scale-95 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </div>
          </div>
        </main>

        {/* 右侧原材溯源伴随窗（宽屏常驻伴随，手机底部半屏 Bottom Sheet） */}
        <RawDossierDrawer
          open={dossierOpen}
          onClose={() => setDossierOpen(false)}
          activeCaseId={dossierCaseId}
          onSelectCaseId={setDossierCaseId}
          activeSource={dossierSource}
          onSelectSource={setDossierSource}
          highlightedTargetId={highlightedTargetId}
          activeEvidence={activeEvidence}
          showResolvedAsr={showResolvedAsr}
          onToggleResolvedAsr={() => setShowResolvedAsr((v) => !v)}
          hasOverlayModalOpen={scheduleOpen || designOpen || byokOpen}
        />
      </div>

      {/* 跨三案排班提醒抽屉 */}
      <ScheduleDrawer
        open={scheduleOpen}
        onClose={() => setScheduleOpen(false)}
        droppedCases={droppedCases}
        confirmedSchedules={confirmedSchedules}
        onToggleConfirm={(id) => {
          const next = !confirmedSchedules[id];
          setConfirmedSchedules((p) => ({ ...p, [id]: next }));
          showToast(next ? '排班事项已确认' : '已取消排班确认');
        }}
        bridgePdfFixed={bridgePdfFixed}
        onJumpOrDropCase={(cid) => handleDropCasePacket(cid)}
        onSelectEvidence={handleSelectEvidence}
      />

      {/* 轻提示 Toast */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed bottom-20 left-1/2 z-50 flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-2xl bg-slate-900/95 px-4 py-2.5 text-xs font-medium text-white shadow-xl"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{toastMsg}</span>
        </div>
      )}

      <DesignDrawer open={designOpen} onClose={() => setDesignOpen(false)} />
      <ByokModal
        open={byokOpen}
        onClose={() => setByokOpen(false)}
        config={llmConfig}
        onSaveConfig={(cfg) => {
          setLlmConfig(cfg);
          showToast(cfg.apiKey ? '已连接实时大模型 API Key' : '已切换回本地零延迟引擎');
        }}
      />
    </div>
  );
}
