import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  FileText,
  KeyRound,
  Mic,
  PackagePlus,
  Radio,
  RotateCcw,
  Send,
  X,
  Zap,
} from 'lucide-react';
import { callOpenAiCompatibleChat, type LlmConfig } from './ai/llmClient';
import { buildDraftPolishPrompt, buildLiveAssistantChatPrompt } from './ai/prompts';
import {
  AssistantCaseBubble,
  type CaseActionRowSummary,
} from './components/AssistantCaseBubble';
import { BridgeSampleWidget } from './components/BridgeSampleWidget';
import { ByokModal } from './components/ByokModal';
import { DesignDrawer } from './components/DesignDrawer';
import { DualLaneCalendarCanvas } from './components/DualLaneCalendarCanvas';
import { FocusedActionCanvas } from './components/FocusedActionCanvas';
import { ForwardedPacketBubble } from './components/ForwardedPacketBubble';
import { PrintOnlyBridgeSheet } from './components/PrintOnlyBridgeSheet';
import { RawDossierDrawer } from './components/RawDossierDrawer';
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
import {
  BREAKING_SIGNAL_PRESETS,
  INITIAL_LIVE_MUTATIONS,
  tryApplyLiveSalesMutation,
} from './engine/liveMutationEngine';
import type {
  ActionItemId,
  BridgeSampleConfig,
  CanvasTab,
  EvidenceRef,
  GuardrailRuleResult,
  LiveContextMutations,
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

const ALL_ACTION_IDS: ActionItemId[] = [
  'c-qiu',
  'c-he',
  'c-internal',
  'b-sample',
  'b-he-quote',
  'a-wei',
  'a-tang',
  'a-zhou',
];

export default function App() {
  // 对话流与材料包投递状态
  const [timeline, setTimeline] = useState<TimelineEvent[]>([]);
  const [droppedCases, setDroppedCases] = useState<ProjectCaseId[]>([]);
  const [processingCase, setProcessingCase] = useState<ProjectCaseId | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [isAnsweringChat, setIsAnsweringChat] = useState(false);
  const [showBreakingTray, setShowBreakingTray] = useState(false);

  // 动态上下文变更状态（喂入新消息实时改排班/水深/配件/档期）
  const [mutations, setMutations] = useState<LiveContextMutations>(INITIAL_LIVE_MUTATIONS);

  // 右侧动态焦点画布（桌面常驻分栏 / 手机专注半屏 Sheet）
  const [canvasTab, setCanvasTab] = useState<CanvasTab>('calendar');
  const [selectedActionId, setSelectedActionId] = useState<ActionItemId>('c-qiu');
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  // 排班锁档与 CRM 同步状态
  const [confirmedSchedules, setConfirmedSchedules] =
    useState<Record<string, boolean>>(INITIAL_SCHEDULE_CONFIRMS);
  const [crmSyncedMap, setCrmSyncedMap] = useState<Record<ProjectCaseId, boolean>>({
    sceneC: false,
    sceneB: false,
    sceneA: false,
  });
  const [completedActions, setCompletedActions] = useState<Record<string, boolean>>({});

  /* ---------- 三案待发草稿状态 ---------- */
  const [cSplitClearing, setCSplitClearing] = useState(true);
  const [cPriceWan, setCPriceWan] = useState('');
  const [cQiuDraft, setCQiuDraft] = useState(() => composeQiuDraft(null));
  const [cHeDraft, setCHeDraft] = useState(() => composeHeReservoirDraft(true, '', false));
  const [cInternalDraft, setCInternalDraft] = useState(() =>
    composeReservoirInternalDraft(true, null),
  );

  const [bSampleConfig, setBSampleConfig] = useState<BridgeSampleConfig>(INITIAL_BRIDGE_CONFIG);
  const [bSinglePriceWan, setBSinglePriceWan] = useState('');
  const [bHeQuoteDraft, setBHeQuoteDraft] = useState(() =>
    composeBridgeHePrivateQuote('', false),
  );

  const [aSplitUnit, setASplitUnit] = useState(true);
  const [aUnitPriceWan, setAUnitPriceWan] = useState('');
  const [aWeiDraft, setAWeiDraft] = useState(() => composeWeiEngineeringDraft(null));
  const [aTangDraft, setATangDraft] = useState(() => composeTangStudentDraft());
  const [aZhouDraft, setAZhouDraft] = useState(() => composeZhouGroupQuoteDraft(true, ''));

  // 原材档案状态
  const [dossierCaseId, setDossierCaseId] = useState<ProjectCaseId>('sceneC');
  const [dossierSource, setDossierSource] = useState<SourceType>('transcript');
  const [highlightedTargetId, setHighlightedTargetId] = useState<string | null>(null);
  const [activeEvidence, setActiveEvidence] = useState<EvidenceRef | null>(null);
  const [showResolvedAsr, setShowResolvedAsr] = useState(true);

  // 说明抽屉、BYOK 弹窗与轻提示
  const [designOpen, setDesignOpen] = useState(false);
  const [byokOpen, setByokOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // BYOK 配置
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
    () => computeSceneCCrmDiffs(cSplitClearing, cPriceWan, mutations.reservoirDepthMeters),
    [cSplitClearing, cPriceWan, mutations.reservoirDepthMeters],
  );

  const bSampleRules = useMemo(() => checkBridgeSampleGuardrails(bSampleConfig), [bSampleConfig]);
  const bHeQuoteRules = useMemo(
    () => checkBridgeHeQuoteGuardrails(bHeQuoteDraft, bSinglePriceWan),
    [bHeQuoteDraft, bSinglePriceWan],
  );
  const bCoverNote = useMemo(() => composeBridgeSampleCoverNote(bSampleConfig), [bSampleConfig]);
  const bCrmDiffs = useMemo(
    () => computeSceneBCrmDiffs(bSinglePriceWan, bSampleConfig, mutations.bridgeSonarConfirmed),
    [bSinglePriceWan, bSampleConfig, mutations.bridgeSonarConfirmed],
  );

  const aWeiRules = useMemo(() => checkWeiEngineeringGuardrails(aWeiDraft), [aWeiDraft]);
  const aTangRules = useMemo(() => checkTangStudentGuardrails(aTangDraft), [aTangDraft]);
  const aZhouRules = useMemo(
    () => checkZhouQuoteGuardrails(aZhouDraft, aSplitUnit, aUnitPriceWan),
    [aZhouDraft, aSplitUnit, aUnitPriceWan],
  );
  const aCrmDiffs = useMemo(
    () => computeSceneACrmDiffs(aSplitUnit, aUnitPriceWan, mutations.labExactDateConfirmed),
    [aSplitUnit, aUnitPriceWan, mutations.labExactDateConfirmed],
  );

  // 注意：当水库已通过突发新消息补齐真实水深后，内部评估单允许写入该实测水深
  const effectiveCInternalRules = useMemo(() => {
    if (!mutations.reservoirDepthMeters) return cInternalRules;
    return cInternalRules.map((r) =>
      r.ruleId === 'internal-honest-depth-gap'
        ? { ...r, passed: cInternalDraft.includes(mutations.reservoirDepthMeters!) }
        : r,
    );
  }, [cInternalRules, cInternalDraft, mutations.reservoirDepthMeters]);

  const bridgePdfFixed =
    Boolean(completedActions['b-sample']) && bSampleConfig.orientationMode === 'landscape_fixed';

  useEffect(() => {
    const pendingTail = '我已记进北洄河项目，调好 A4 横版后单独发您 PDF。';
    const fixedTail = '我已调成 A4 横版防裁切 PDF，在北洄河项目那边单独发您。';
    setCHeDraft((prev) =>
      bridgePdfFixed ? prev.replace(pendingTail, fixedTail) : prev.replace(fixedTail, pendingTail),
    );
  }, [bridgePdfFixed]);

  const classifyRowStatus = (
    id: ActionItemId,
    rules: GuardrailRuleResult[],
    priceValue?: string,
  ): CaseActionRowSummary['status'] => {
    const blocks = rules.filter((r) => !r.passed && r.severity === 'block');
    if (blocks.length === 0 && completedActions[id]) return 'done';
    const pendingPrice =
      priceValue !== undefined && (!priceValue.trim() || /^\d+\.$/.test(priceValue.trim()));
    const nonPriceBlocks = blocks.filter((r) => !(pendingPrice && r.ruleId.includes('price')));
    if (nonPriceBlocks.length > 0) return 'blocked';
    if (blocks.length > 0) return 'needs_price';
    return 'ready';
  };

  const getActionRowsForCase = (cid: ProjectCaseId): CaseActionRowSummary[] => {
    if (cid === 'sceneC') {
      return [
        {
          id: 'c-qiu',
          title: '发业主邱主任 ·《局部资料与到场配合清单》',
          meta: '明日下午前 · 已避开公司介绍/价格/外发整套 3 项禁忌',
          status: classifyRowStatus('c-qiu', cQiuRules),
        },
        {
          id: 'c-he',
          title: '回代理贺旭 ·《砚湖一期坝检概算（清杂留空）》',
          meta: cPriceWan.trim()
            ? `周五 12:00前 · 已填核定价 ${cPriceWan} 万`
            : '周五 12:00前 · 待确认一期坝检商务核定价',
          status: classifyRowStatus('c-he', cHeRules, cPriceWan),
        },
        {
          id: 'c-internal',
          title: '提报工具研发组 ·《S2 小夹爪拦污栅边界评估》',
          meta: mutations.reservoirDepthMeters
            ? `今日发起 · 已同步实测水深 ${mutations.reservoirDepthMeters}m`
            : '今日发起 · 含真实水深待补说明与节后预排班',
          status: classifyRowStatus('c-internal', effectiveCInternalRules),
        },
      ];
    }
    if (cid === 'sceneB') {
      return [
        {
          id: 'b-sample',
          title: '《望桐桥 P07 巡查影像索引（样例）》A4 横版 PDF',
          meta: '发贺旭转交袁工 · 7列完整防裁切 · 支持真打印导出 PDF',
          status: classifyRowStatus('b-sample', bSampleRules),
        },
        {
          id: 'b-he-quote',
          title: '私发代理贺旭 ·《望桐单桥重算价 & 沅砺抬头购机价》',
          meta: bSinglePriceWan.trim()
            ? `与袁工材料隔离 · 单桥 ${bSinglePriceWan} 万${mutations.bridgeSonarConfirmed ? ' · 含声呐选配' : ''}`
            : '与袁工材料严格隔离 · 待填闫姐单桥重算核定价',
          status: classifyRowStatus('b-he-quote', bHeQuoteRules, bSinglePriceWan),
        },
      ];
    }
    return [
      {
        id: 'a-wei',
        title: '转工程魏巍 ·《多传感器同步需求转译 & 锁 12/28 借测》',
        meta: mutations.labExactDateConfirmed
          ? `已锁定 ${mutations.labExactDateConfirmed} 借测 · 查采集端时间戳`
          : '今日转交 · 查双固件采集端时间戳 & 25fps 无烧字原片',
        status: classifyRowStatus('a-wei', aWeiRules),
      },
      {
        id: 'a-tang',
        title: '回博士生唐沐 ·《25fps 时间戳 CSV 样数据 & Python 脚本》',
        meta: '周五午饭前 · 内附可下载 CSV 样数据与 Python 读取脚本',
        status: classifyRowStatus('a-tang', aTangRules),
      },
      {
        id: 'a-zhou',
        title: '发课题微信群（周岚老师）·《1主+1选配拆分报价》',
        meta: aUnitPriceWan.trim()
          ? `单套 ${aUnitPriceWan} 万 · 避开48万单一来源 · 未加密直传`
          : '避开48万单一来源红线 · 待填单套科研包核定价',
        status: classifyRowStatus('a-zhou', aZhouRules, aSplitUnit ? aUnitPriceWan : undefined),
      },
    ];
  };

  /* ---------- 打开焦点画布中的指定标签或动作 ---------- */
  const openActionInCanvas = (actionId: ActionItemId) => {
    setSelectedActionId(actionId);
    setCanvasTab('deliverable');
    setMobileSheetOpen(true);
  };

  const openCalendarInCanvas = () => {
    setCanvasTab('calendar');
    setMobileSheetOpen(true);
  };

  /* ---------- 投递现场材料包 ---------- */
  const defaultActionForCase: Record<ProjectCaseId, ActionItemId> = {
    sceneC: 'c-qiu',
    sceneB: 'b-sample',
    sceneA: 'a-tang',
  };

  const handleDropCasePacket = (caseId: ProjectCaseId, focusAction?: ActionItemId) => {
    const targetAction = focusAction ?? defaultActionForCase[caseId];
    if (droppedSetRef.current.has(caseId)) {
      document.getElementById(`case-block-${caseId}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
      setSelectedActionId(targetAction);
      setCanvasTab('deliverable');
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
      setSelectedActionId(targetAction);
      setCanvasTab('deliverable');
      window.requestAnimationFrame(() => {
        document.getElementById(`case-block-${caseId}`)?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      });
    }, 450);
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
      setCanvasTab('calendar');
      showToast(`已统合消化 ${remaining.length} 场现场材料并更新双泳道排班周历`);
    }, 520);
    dropTimersRef.current.push(timer);
  };

  /* ---------- 原文证据跳转 ---------- */
  const handleSelectEvidence = (ev: EvidenceRef) => {
    setDossierCaseId(ev.caseId);
    setDossierSource(ev.source);
    setActiveEvidence(ev);
    setHighlightedTargetId(null);
    setCanvasTab('dossier');
    setMobileSheetOpen(true);
    window.requestAnimationFrame(() => {
      setHighlightedTargetId(ev.targetId);
    });
  };

  const handleInspectPacketAttachment = (caseId: ProjectCaseId, source: SourceType) => {
    setDossierCaseId(caseId);
    setDossierSource(source);
    setActiveEvidence(null);
    setHighlightedTargetId(null);
    setCanvasTab('dossier');
    setMobileSheetOpen(true);
  };

  /* ---------- 复制办结并顺滑推进下一项 ---------- */
  const advanceToNextPending = (justFinishedId: ActionItemId) => {
    const activePool = ALL_ACTION_IDS.filter((aid) => {
      const belongCase: ProjectCaseId = aid.startsWith('c-')
        ? 'sceneC'
        : aid.startsWith('b-')
          ? 'sceneB'
          : 'sceneA';
      return droppedSetRef.current.has(belongCase);
    });
    const nextPending = activePool.find(
      (aid) => aid !== justFinishedId && !completedActions[aid],
    );
    if (nextPending) {
      setSelectedActionId(nextPending);
    }
  };

  const handleToggleActionComplete = async (actionId: ActionItemId, copyText?: string) => {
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
      showToast(copied ? '已复制文本并标记办结' : '已标记事项办结');
      advanceToNextPending(actionId);
    } else {
      showToast('已撤回办结状态');
    }
  };

  /* ---------- 价格槽更新 ---------- */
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

  /* ---------- 发送新消息：优先执行动态状态变更引擎，再走智能问答 ---------- */
  const handleSendInput = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || isAnsweringChat) return;
    setChatInput('');
    setShowBreakingTray(false);

    setTimeline((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, kind: 'user_question', text: trimmed, timestamp: nowTimeStr() },
    ]);

    // 第一层：检查是否为新收到的销售突发动态或日程创建指令（真正修改系统状态！）
    const mutationOutcome = tryApplyLiveSalesMutation(trimmed, mutations);
    if (mutationOutcome) {
      const nextM = mutationOutcome.nextMutations;
      setMutations(nextM);

      if (nextM.reservoirDepthMeters !== mutations.reservoirDepthMeters) {
        setCQiuDraft(composeQiuDraft(nextM.reservoirDepthMeters));
        setCInternalDraft(composeReservoirInternalDraft(cSplitClearing, nextM.reservoirDepthMeters));
      }
      if (nextM.bridgeSonarConfirmed && !mutations.bridgeSonarConfirmed) {
        setBHeQuoteDraft(composeBridgeHePrivateQuote(bSinglePriceWan, true));
      }
      if (nextM.labExactDateConfirmed !== mutations.labExactDateConfirmed) {
        setAWeiDraft(composeWeiEngineeringDraft(nextM.labExactDateConfirmed));
        setConfirmedSchedules((p) => ({ ...p, 'sch-a-loaner-1228': true }));
      }

      if (mutationOutcome.openActionId) {
        setSelectedActionId(mutationOutcome.openActionId);
      }
      if (mutationOutcome.openCanvasTab) {
        setCanvasTab(mutationOutcome.openCanvasTab);
      }

      setTimeline((prev) => [
        ...prev,
        {
          id: `mut-${Date.now()}`,
          kind: 'assistant_answer',
          text: mutationOutcome.replyText,
          timestamp: nowTimeStr(),
          mutationsApplied: mutationOutcome.mutationsApplied,
          openCanvasTab: mutationOutcome.openCanvasTab,
          openActionId: mutationOutcome.openActionId,
        },
      ]);
      showToast('小汐已根据新消息同步更新排班与待发草稿');
      window.requestAnimationFrame(() => {
        chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
      });
      return;
    }

    // 第二层：若配置了 BYOK Key 走实时大模型，否则走零延迟跨案知识检索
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

  /* ---------- BYOK 单卡润色 ---------- */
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
      showToast('已按要求微调话术并完成红线复检');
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
    setMutations(INITIAL_LIVE_MUTATIONS);
    setCanvasTab('calendar');
    setSelectedActionId('c-qiu');
    setMobileSheetOpen(false);
    setConfirmedSchedules(INITIAL_SCHEDULE_CONFIRMS);
    setCrmSyncedMap({ sceneC: false, sceneB: false, sceneA: false });
    setCompletedActions({});
    setCSplitClearing(true);
    setCPriceWan('');
    setCQiuDraft(composeQiuDraft(null));
    setCHeDraft(composeHeReservoirDraft(true, '', false));
    setCInternalDraft(composeReservoirInternalDraft(true, null));
    setBSampleConfig(INITIAL_BRIDGE_CONFIG);
    setBSinglePriceWan('');
    setBHeQuoteDraft(composeBridgeHePrivateQuote('', false));
    setASplitUnit(true);
    setAUnitPriceWan('');
    setAWeiDraft(composeWeiEngineeringDraft(null));
    setATangDraft(composeTangStudentDraft());
    setAZhouDraft(composeZhouGroupQuoteDraft(true, ''));
    setActiveEvidence(null);
    setHighlightedTargetId(null);
    setPolishErrors({});
    showToast('已重置全部会话、排班与交付物状态');
  };

  /* ---------- 渲染当前聚焦的单一交付件画布 ---------- */
  const renderSelectedDeliverable = () => {
    const nextActionFn = () => {
      const idx = ALL_ACTION_IDS.indexOf(selectedActionId);
      const nextId = ALL_ACTION_IDS[(idx + 1) % ALL_ACTION_IDS.length];
      setSelectedActionId(nextId);
    };

    switch (selectedActionId) {
      case 'c-qiu':
        return (
          <FocusedActionCanvas
            id="c-qiu"
            recipientBadge="砚湖水库 · 发业主邱主任"
            title="《需配合调阅局部资料及现场人员清单》"
            deadline="明日 12/23 周三下午前"
            draft={cQiuDraft}
            onChangeDraft={(v) => {
              setCQiuDraft(v);
              setCompletedActions((p) => ({ ...p, 'c-qiu': false }));
            }}
            onResetDraft={() => {
              setCQiuDraft(composeQiuDraft(mutations.reservoirDepthMeters));
              setCompletedActions((p) => ({ ...p, 'c-qiu': false }));
            }}
            guardrails={cQiuRules}
            landmines={QIU_LANDMINE_PRESETS}
            completed={Boolean(completedActions['c-qiu'])}
            onToggleComplete={(txt) => void handleToggleActionComplete('c-qiu', txt)}
            onNextPendingAction={nextActionFn}
            onSelectEvidence={handleSelectEvidence}
            onToast={showToast}
            hasApiKey={Boolean(llmConfig.apiKey.trim())}
            isPolishing={polishingId === 'c-qiu'}
            polishError={polishErrors['c-qiu']}
            onPolishWithAi={(inst) =>
              handlePolishCard({
                cardId: 'c-qiu',
                recipientDesc: '水库运行中心邱主任（业主）',
                hardRulesDesc: '严禁附公司介绍/彩页、严禁提价格预算、严禁要求外发资料室整套旧片',
                currentDraft: cQiuDraft,
                instruction: inst,
                applyDraft: setCQiuDraft,
              })
            }
            onOpenByokModal={() => setByokOpen(true)}
          />
        );

      case 'c-he':
        return (
          <FocusedActionCanvas
            id="c-he"
            recipientBadge="砚湖水库 · 回代理贺旭（沅砺工程）"
            title="《一期迎水面坝检概算（清杂留空拒保）& 维修框架核实》"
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
                label: '推荐：只报坝检 · 清杂留空',
                active: cSplitClearing,
                onClick: () => {
                  if (cSplitClearing) return;
                  setCSplitClearing(true);
                  setCHeDraft(composeHeReservoirDraft(true, cPriceWan, bridgePdfFixed));
                  setCInternalDraft(
                    composeReservoirInternalDraft(true, mutations.reservoirDepthMeters),
                  );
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
                  setCInternalDraft(
                    composeReservoirInternalDraft(false, mutations.reservoirDepthMeters),
                  );
                  setCompletedActions((p) => ({ ...p, 'c-he': false }));
                },
              },
            ]}
            priceSlot={{
              label: '一期坝检核定价：',
              value: cPriceWan,
              placeholder: '4.8',
              quickFillLabel: '填入闫姐核定价 4.8 万',
              quickFillValue: '4.8',
              onChange: handleUpdateCPrice,
            }}
            completed={Boolean(completedActions['c-he'])}
            onToggleComplete={(txt) => void handleToggleActionComplete('c-he', txt)}
            onNextPendingAction={nextActionFn}
            onSelectEvidence={handleSelectEvidence}
            onToast={showToast}
            hasApiKey={Boolean(llmConfig.apiKey.trim())}
            isPolishing={polishingId === 'c-he'}
            polishError={polishErrors['c-he']}
            onPolishWithAi={(inst) =>
              handlePolishCard({
                cardId: 'c-he',
                recipientDesc: '代理商贺旭',
                hardRulesDesc: '清杂必须暂空拒保，保留维修框架适用清单核实追问',
                currentDraft: cHeDraft,
                instruction: inst,
                verifiedPriceWan: cPriceWan,
                applyDraft: setCHeDraft,
              })
            }
            onOpenByokModal={() => setByokOpen(true)}
          />
        );

      case 'c-internal':
        return (
          <FocusedActionCanvas
            id="c-internal"
            recipientBadge="砚湖水库 · 提报沧汀内部工具研发组"
            title="《S2 小机械爪对拦污栅缠绕物边界评估 & 节后预排期单》"
            deadline="今日发起评估"
            draft={cInternalDraft}
            onChangeDraft={(v) => {
              setCInternalDraft(v);
              setCompletedActions((p) => ({ ...p, 'c-internal': false }));
            }}
            onResetDraft={() => {
              setCInternalDraft(
                composeReservoirInternalDraft(cSplitClearing, mutations.reservoirDepthMeters),
              );
              setCompletedActions((p) => ({ ...p, 'c-internal': false }));
            }}
            guardrails={effectiveCInternalRules}
            completed={Boolean(completedActions['c-internal'])}
            onToggleComplete={(txt) => {
              setConfirmedSchedules((p) => ({ ...p, 'sch-c-post-newyear': true }));
              void handleToggleActionComplete('c-internal', txt);
            }}
            onNextPendingAction={nextActionFn}
            onSelectEvidence={handleSelectEvidence}
            onToast={showToast}
            hasApiKey={Boolean(llmConfig.apiKey.trim())}
            onOpenByokModal={() => setByokOpen(true)}
          />
        );

      case 'b-sample':
        return (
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
            onTriggerPrintPdf={() => window.print()}
            onSelectEvidence={handleSelectEvidence}
          />
        );

      case 'b-he-quote':
        return (
          <FocusedActionCanvas
            id="b-he-quote"
            recipientBadge="北洄河桥梁 · 私发代理贺旭（与袁工材料隔离）"
            title="《望桐单桥含差旅重算价 & 沅砺抬头 S2 自购机报价》"
            deadline="今晚单独私发"
            draft={bHeQuoteDraft}
            onChangeDraft={(v) => {
              setBHeQuoteDraft(v);
              setCompletedActions((p) => ({ ...p, 'b-he-quote': false }));
            }}
            onResetDraft={() => {
              setBHeQuoteDraft(
                composeBridgeHePrivateQuote(bSinglePriceWan, mutations.bridgeSonarConfirmed),
              );
              setCompletedActions((p) => ({ ...p, 'b-he-quote': false }));
            }}
            guardrails={bHeQuoteRules}
            landmines={SCENE_B_HE_LANDMINES}
            priceSlot={{
              label: '望桐单桥核定价：',
              value: bSinglePriceWan,
              placeholder: '3.8',
              quickFillLabel: '填入闫姐单桥价 3.8 万',
              quickFillValue: '3.8',
              onChange: handleUpdateBPrice,
            }}
            completed={Boolean(completedActions['b-he-quote'])}
            onToggleComplete={(txt) => void handleToggleActionComplete('b-he-quote', txt)}
            onNextPendingAction={nextActionFn}
            onSelectEvidence={handleSelectEvidence}
            onToast={showToast}
            hasApiKey={Boolean(llmConfig.apiKey.trim())}
            onOpenByokModal={() => setByokOpen(true)}
          />
        );

      case 'a-wei':
        return (
          <FocusedActionCanvas
            id="a-wei"
            recipientBadge="湾屿理工 · 转内部工程团队魏巍"
            title="《多传感器同步实验需求转译 & 双固件时间戳核查 + 借测锁档》"
            deadline="今日转交"
            draft={aWeiDraft}
            onChangeDraft={(v) => {
              setAWeiDraft(v);
              setCompletedActions((p) => ({ ...p, 'a-wei': false }));
            }}
            onResetDraft={() => {
              setAWeiDraft(composeWeiEngineeringDraft(mutations.labExactDateConfirmed));
              setCompletedActions((p) => ({ ...p, 'a-wei': false }));
            }}
            guardrails={aWeiRules}
            completed={Boolean(completedActions['a-wei'])}
            onToggleComplete={(txt) => {
              setConfirmedSchedules((p) => ({ ...p, 'sch-a-loaner-1228': true }));
              void handleToggleActionComplete('a-wei', txt);
            }}
            onNextPendingAction={nextActionFn}
            onSelectEvidence={handleSelectEvidence}
            onToast={showToast}
            hasApiKey={Boolean(llmConfig.apiKey.trim())}
            onOpenByokModal={() => setByokOpen(true)}
          />
        );

      case 'a-tang':
        return (
          <FocusedActionCanvas
            id="a-tang"
            recipientBadge="湾屿理工 · 回博士生唐沐"
            title="《25fps 采集端时间戳 CSV 样数据 & Python 对齐读取脚本》"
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
            showLabCsvArtifact
            completed={Boolean(completedActions['a-tang'])}
            onToggleComplete={(txt) => void handleToggleActionComplete('a-tang', txt)}
            onNextPendingAction={nextActionFn}
            onSelectEvidence={handleSelectEvidence}
            onToast={showToast}
            hasApiKey={Boolean(llmConfig.apiKey.trim())}
            onOpenByokModal={() => setByokOpen(true)}
          />
        );

      case 'a-zhou':
        return (
          <FocusedActionCanvas
            id="a-zhou"
            recipientBadge="湾屿理工 · 发课题组微信群（周岚老师）"
            title="《汐眼 S2 科研配置拆分报价（1套主报 + 二号机选配 · 未加密）》"
            deadline="核价后直发群里"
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
                label: '推荐：1套主报 + 二号机选配',
                active: aSplitUnit,
                onClick: () => {
                  if (aSplitUnit) return;
                  setASplitUnit(true);
                  setAZhouDraft(composeZhouGroupQuoteDraft(true, aUnitPriceWan));
                  setCompletedActions((p) => ({ ...p, 'a-zhou': false }));
                },
              },
              {
                label: '试选踩雷：直开 48 万整单',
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
                    label: '单套科研包核定价：',
                    value: aUnitPriceWan,
                    placeholder: '19.8',
                    quickFillLabel: '填入单套科研包价 19.8 万',
                    quickFillValue: '19.8',
                    onChange: handleUpdateAPrice,
                  }
                : undefined
            }
            completed={Boolean(completedActions['a-zhou'])}
            onToggleComplete={(txt) => void handleToggleActionComplete('a-zhou', txt)}
            onNextPendingAction={nextActionFn}
            onSelectEvidence={handleSelectEvidence}
            onToast={showToast}
            hasApiKey={Boolean(llmConfig.apiKey.trim())}
            onOpenByokModal={() => setByokOpen(true)}
          />
        );
    }
  };

  const remainingCases = CASE_ORDER.filter((c) => !droppedCases.includes(c));
  const getCaseProgress = (cid: ProjectCaseId) => {
    const rows = getActionRowsForCase(cid);
    const done = rows.filter((r) => r.status === 'done').length;
    return { done, total: rows.length };
  };

  /* ---------- 动态右侧/半屏焦点画布内部结构 ---------- */
  const renderCanvasBody = () => (
    <div className="flex h-full flex-col bg-white">
      {/* 画布顶部极简分段切换器 */}
      <div className="flex items-center justify-between gap-2 border-b border-zinc-200/80 px-4 py-2.5">
        <div role="tablist" className="flex gap-1 rounded-xl bg-zinc-100/90 p-1">
          <button
            type="button"
            role="tab"
            aria-selected={canvasTab === 'deliverable'}
            onClick={() => setCanvasTab('deliverable')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
              canvasTab === 'deliverable'
                ? 'bg-white text-zinc-900 shadow-sm'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            焦点交付件
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={canvasTab === 'calendar'}
            onClick={() => setCanvasTab('calendar')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
              canvasTab === 'calendar'
                ? 'bg-white text-zinc-900 shadow-sm'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            <Calendar className="h-3.5 w-3.5" />
            双泳道周历
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={canvasTab === 'dossier'}
            onClick={() => setCanvasTab('dossier')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
              canvasTab === 'dossier'
                ? 'bg-white text-zinc-900 shadow-sm'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            <Mic className="h-3.5 w-3.5" />
            录音与原材
          </button>
        </div>

        <button
          type="button"
          onClick={() => setMobileSheetOpen(false)}
          aria-label="关闭画布"
          className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-zinc-100 text-zinc-600 hover:bg-zinc-200 lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 sm:p-5">
        {canvasTab === 'deliverable' && renderSelectedDeliverable()}

        {canvasTab === 'calendar' && (
          <DualLaneCalendarCanvas
            mutations={mutations}
            confirmedSchedules={confirmedSchedules}
            onToggleScheduleConfirm={(sid) => {
              const next = !confirmedSchedules[sid];
              setConfirmedSchedules((p) => ({ ...p, [sid]: next }));
              showToast(next ? '已锁定该排班档期' : '已取消锁档');
            }}
            bridgePdfFixed={bridgePdfFixed}
            onOpenAction={(aid) => {
              const belongCase: ProjectCaseId = aid.startsWith('c-')
                ? 'sceneC'
                : aid.startsWith('b-')
                  ? 'sceneB'
                  : 'sceneA';
              if (!droppedSetRef.current.has(belongCase)) {
                handleDropCasePacket(belongCase, aid);
              } else {
                setSelectedActionId(aid);
                setCanvasTab('deliverable');
              }
            }}
            onSelectEvidence={handleSelectEvidence}
          />
        )}

        {canvasTab === 'dossier' && (
          <RawDossierDrawer
            activeCaseId={dossierCaseId}
            onSelectCaseId={setDossierCaseId}
            activeSource={dossierSource}
            onSelectSource={setDossierSource}
            highlightedTargetId={highlightedTargetId}
            onHighlightTarget={setHighlightedTargetId}
            activeEvidence={activeEvidence}
            showResolvedAsr={showResolvedAsr}
            onToggleResolvedAsr={() => setShowResolvedAsr((v) => !v)}
          />
        )}
      </div>
    </div>
  );

  const [isDesktopLg, setIsDesktopLg] = useState<boolean>(
    () => typeof window !== 'undefined' && window.innerWidth >= 1024,
  );
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia('(min-width: 1024px)');
    const sync = () => setIsDesktopLg(mql.matches);
    sync();
    mql.addEventListener('change', sync);
    return () => mql.removeEventListener('change', sync);
  }, []);

  return (
    <>
      {/* 真实 A4 横向 PDF 打印专用 DOM（平时隐藏，window.print() 时独占一页纸） */}
      <PrintOnlyBridgeSheet config={bSampleConfig} />

      <div id="app-screen-shell" className="flex h-dvh flex-col overflow-hidden bg-[#FAFAFA] text-zinc-900">
        {/* 极简顶栏 */}
        <header className="z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-zinc-200/80 bg-white/95 px-3.5 backdrop-blur sm:px-5">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-zinc-900 text-xs font-bold text-white">
              汐
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-sm font-semibold tracking-tight text-zinc-950">
                  小汐 · 沧汀销售秘书
                </h1>
                <span className="hidden text-xs text-zinc-400 sm:inline">
                  {SCENE_META.salesOwner} · {SCENE_META.workbenchTime}
                </span>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {/* 手机端打开右侧画布（周历/原材/当前交付）的快捷入口 */}
            <button
              type="button"
              onClick={openCalendarInCanvas}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50 lg:hidden"
            >
              <Calendar className="h-3.5 w-3.5 text-zinc-500" />
              周历/画布
            </button>

            <button
              type="button"
              onClick={() => setByokOpen(true)}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              <KeyRound className="h-3.5 w-3.5 text-zinc-500" />
              <span className="hidden sm:inline">
                {llmConfig.apiKey ? '实时AI已连' : 'Prompt/Key'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setDesignOpen(true)}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              <BookOpen className="h-3.5 w-3.5 text-zinc-500" />
              <span className="hidden sm:inline">设计说明</span>
            </button>

            {(timeline.length > 0 || mutations !== INITIAL_LIVE_MUTATIONS) && (
              <button
                type="button"
                onClick={handleResetAll}
                title="重置全部演示状态"
                className="inline-flex min-h-[34px] items-center rounded-xl border border-zinc-200 bg-white p-2 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </header>

        {/* 主体布局：左窄导航（xl） + 中间极简秘书流 + 右侧焦点画布（lg 分栏 / 手机 Bottom Sheet） */}
        <div className="flex min-h-0 flex-1">
          {/* 桌面左侧极简项目导航（xl >= 1280px） */}
          <aside className="hidden w-[228px] shrink-0 flex-col justify-between border-r border-zinc-200/80 bg-white p-3 xl:flex">
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between px-1.5">
                  <span className="text-[11px] font-semibold text-zinc-400">手头现场材料包</span>
                  {remainingCases.length > 1 && (
                    <button
                      type="button"
                      onClick={handleDropAllRemaining}
                      className="text-[11px] font-medium text-zinc-900 hover:underline"
                    >
                      全发
                    </button>
                  )}
                </div>

                <div className="mt-1.5 space-y-1">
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
                        className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs transition-colors hover:bg-zinc-100/80"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                              !isDropped
                                ? 'bg-zinc-300'
                                : allDone
                                  ? 'bg-emerald-500'
                                  : 'bg-amber-500'
                            }`}
                          />
                          <span className="truncate font-medium text-zinc-800">{b.shortTitle}</span>
                        </span>
                        <span className="shrink-0 font-mono text-[10.5px] text-zinc-400">
                          {!isDropped ? '待投递' : allDone ? '✓' : `${prog.done}/${prog.total}`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-zinc-100 pt-3">
                <span className="px-1.5 text-[11px] font-semibold text-zinc-400">
                  模拟收到最新突发消息
                </span>
                <div className="mt-1.5 space-y-1">
                  {BREAKING_SIGNAL_PRESETS.map((sig) => (
                    <button
                      key={sig.id}
                      type="button"
                      onClick={() => void handleSendInput(sig.rawMessage)}
                      className="w-full rounded-xl border border-zinc-200/75 bg-zinc-50/70 px-2.5 py-2 text-left transition-colors hover:border-zinc-300 hover:bg-white"
                    >
                      <span className="block text-[10px] font-semibold text-zinc-500">
                        📲 {sig.badge}
                      </span>
                      <span className="mt-0.5 block text-[11.5px] font-medium leading-snug text-zinc-800">
                        {sig.title}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <p className="px-1 text-[11px] text-zinc-400">
              机型：{PRODUCT_CONTEXT.productName}（带缆观察级）
            </p>
          </aside>

          {/* 中栏：极简呼吸感秘书对话流 */}
          <main className="flex min-w-0 flex-1 flex-col">
            <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-7">
              <div className="mx-auto max-w-[640px] space-y-7">
                {/* 极简开场引导：直接甩包入流 */}
                <section className="space-y-3.5">
                  <div className="flex items-center gap-2">
                    <span className="flex h-5 w-5 items-center justify-center rounded-md bg-zinc-900 text-[10px] font-bold text-white">
                      汐
                    </span>
                    <span className="font-mono text-[11px] text-zinc-400">18:00 · 晚间复盘</span>
                  </div>

                  <p className="text-[15px] leading-relaxed text-zinc-800">
                    林可，这周刚跑完的<strong>砚湖水库、北洄河桥梁、湾屿理工</strong>三组现场碎片我都替你归拢在下面了。把材料包丢给我，我自动帮你对清旧卡偏差、排好免跑日程与样机档期，并把待发消息和表格办妥。
                  </p>

                  {/* 干净克制的三案材料包选择列表 */}
                  <div className="overflow-hidden rounded-2xl border border-zinc-200/90 bg-white divide-y divide-zinc-100 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                    {CASE_ORDER.map((cid) => {
                      const b = CASE_BUNDLES[cid];
                      const isDropped = droppedCases.includes(cid);
                      return (
                        <button
                          key={cid}
                          type="button"
                          onClick={() => handleDropCasePacket(cid)}
                          className="flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-zinc-50 active:bg-zinc-100/70"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-sm">{b.avatarEmoji}</span>
                              <span className="text-[13.5px] font-semibold text-zinc-900">
                                {b.shortTitle}
                              </span>
                              <span className="font-mono text-[11px] text-zinc-400">
                                {b.projectCode}
                              </span>
                            </div>
                            <p className="mt-0.5 truncate text-xs text-zinc-500">
                              {b.packetTraySubtitle}
                            </p>
                          </div>

                          <span
                            className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${
                              isDropped
                                ? 'bg-zinc-100 text-zinc-500'
                                : 'bg-zinc-900 text-white'
                            }`}
                          >
                            {isDropped ? (
                              <>
                                <Check className="h-3 w-3" />
                                已投递
                              </>
                            ) : (
                              <>
                                交给小汐
                                <ArrowRight className="h-3 w-3" />
                              </>
                            )}
                          </span>
                        </button>
                      );
                    })}

                    {remainingCases.length > 1 && (
                      <button
                        type="button"
                        onClick={handleDropAllRemaining}
                        className="flex min-h-[46px] w-full items-center justify-center gap-1.5 bg-zinc-50/80 px-4 py-2.5 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-100"
                      >
                        <Zap className="h-3.5 w-3.5" />
                        一键把 {remainingCases.length} 场积压材料全部交给小汐统合处理
                      </button>
                    )}
                  </div>
                </section>

                {/* 动态对话事件流 */}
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
                          actionRows={getActionRowsForCase(ev.caseId)}
                          selectedActionId={selectedActionId}
                          onSelectAction={openActionInCanvas}
                          crmDiffs={diffs}
                          crmSynced={crmSyncedMap[ev.caseId]}
                          onToggleCrmSync={() => {
                            const next = !crmSyncedMap[ev.caseId];
                            setCrmSyncedMap((p) => ({ ...p, [ev.caseId]: next }));
                            showToast(
                              next
                                ? `已更新 ${CASE_BUNDLES[ev.caseId].projectCode} 系统项目卡`
                                : '已撤回项目卡更新',
                            );
                          }}
                          onOpenCalendar={openCalendarInCanvas}
                          onJumpToBridgeFix={() => handleDropCasePacket('sceneB', 'b-sample')}
                          reservoirDepthMeters={
                            ev.caseId === 'sceneC' ? mutations.reservoirDepthMeters : null
                          }
                          onSelectEvidence={handleSelectEvidence}
                        />
                      </div>
                    );
                  }

                  if (ev.kind === 'user_question') {
                    return (
                      <div key={ev.id} className="flex justify-end">
                        <div className="max-w-md rounded-2xl border border-zinc-200/80 bg-zinc-100 px-4 py-2.5 text-[14px] leading-relaxed text-zinc-900">
                          {ev.text}
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div key={ev.id} className="space-y-2.5">
                      <div className="flex items-center gap-2">
                        <span className="flex h-5 w-5 items-center justify-center rounded-md bg-zinc-900 text-[10px] font-bold text-white">
                          汐
                        </span>
                        <span className="font-mono text-[11px] text-zinc-400">{ev.timestamp}</span>
                      </div>

                      <p className="whitespace-pre-wrap text-[14.5px] leading-relaxed text-zinc-800">
                        {ev.text.split('**').map((part, idx) =>
                          idx % 2 === 1 ? (
                            <strong key={idx} className="font-semibold text-zinc-950">
                              {part}
                            </strong>
                          ) : (
                            <span key={idx}>{part}</span>
                          ),
                        )}
                      </p>

                      {/* 动态状态变更回执（证明系统真把新消息写进了排班/草稿/项目卡！） */}
                      {ev.mutationsApplied && ev.mutationsApplied.length > 0 && (
                        <div className="rounded-2xl border border-zinc-200 bg-white p-3.5 text-xs shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                          <span className="font-semibold text-zinc-900">已自动执行状态更新：</span>
                          <ul className="mt-1.5 space-y-1 text-zinc-600">
                            {ev.mutationsApplied.map((m, i) => (
                              <li key={i} className="flex items-start gap-1.5">
                                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                                <span>{m}</span>
                              </li>
                            ))}
                          </ul>
                          {(ev.openCanvasTab || ev.openActionId) && (
                            <button
                              type="button"
                              onClick={() => {
                                if (ev.openActionId) setSelectedActionId(ev.openActionId);
                                if (ev.openCanvasTab) setCanvasTab(ev.openCanvasTab);
                                setMobileSheetOpen(true);
                              }}
                              className="mt-2.5 inline-flex items-center gap-1 font-semibold text-zinc-900 underline decoration-zinc-300 underline-offset-2 hover:decoration-zinc-900"
                            >
                              在画布中查看更新结果 →
                            </button>
                          )}
                        </div>
                      )}

                      {ev.evidences && ev.evidences.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {ev.evidences.map((ref) => (
                            <button
                              key={ref.id}
                              type="button"
                              onClick={() => handleSelectEvidence(ref)}
                              className="inline-flex items-center gap-0.5 rounded-md bg-zinc-100 px-2 py-0.5 font-mono text-[11px] text-zinc-600 hover:bg-zinc-200 hover:text-zinc-950"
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
                          className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800"
                        >
                          <PackagePlus className="h-3.5 w-3.5" />
                          把「{CASE_BUNDLES[ev.suggestDropCaseId].shortTitle}」材料包也交给小汐
                        </button>
                      )}
                    </div>
                  );
                })}

                {(processingCase || isAnsweringChat) && (
                  <div className="flex items-center gap-2 text-xs text-zinc-400">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-zinc-900" />
                    <span>
                      {processingCase
                        ? `正在消化 ${CASE_BUNDLES[processingCase].shortTitle} 材料并排雷拟稿…`
                        : '正在处理…'}
                    </span>
                  </div>
                )}

                <div ref={chatEndRef} className="h-2" />
              </div>
            </div>

            {/* 底部极简输入坞：支持喂入突发动态、自由建日程与跨案追问 */}
            <div className="shrink-0 border-t border-zinc-200/80 bg-white/95 px-3.5 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:px-6">
              <div className="mx-auto max-w-[640px] space-y-2">
                {showBreakingTray && (
                  <div className="grid gap-1.5 rounded-2xl border border-zinc-200 bg-zinc-50 p-2.5 sm:grid-cols-3">
                    {BREAKING_SIGNAL_PRESETS.map((sig) => (
                      <button
                        key={sig.id}
                        type="button"
                        onClick={() => void handleSendInput(sig.rawMessage)}
                        className="rounded-xl border border-zinc-200/80 bg-white p-2.5 text-left transition-colors hover:border-zinc-400"
                      >
                        <span className="block text-[10px] font-semibold text-zinc-400">
                          📲 {sig.badge}
                        </span>
                        <span className="mt-0.5 block text-xs font-medium text-zinc-900">
                          {sig.title}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  <button
                    type="button"
                    onClick={() => setShowBreakingTray((v) => !v)}
                    className={`inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                      showBreakingTray
                        ? 'border-zinc-900 bg-zinc-900 text-white'
                        : 'border-zinc-300 bg-white text-zinc-800 hover:bg-zinc-100'
                    }`}
                  >
                    <Radio className="h-3 w-3" />
                    喂入突发新微信
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      void handleSendInput('提醒我周四下午三点给商务闫姐打电话核单桥差旅')
                    }
                    className="min-h-[30px] shrink-0 rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                  >
                    + 试输：提醒我周四下午三点找闫姐核价
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleSendInput('望桐桥 P07 表打印缺哪一列？')}
                    className="min-h-[30px] shrink-0 rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                  >
                    望桐桥 P07 缺哪一列？
                  </button>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleSendInput(chatInput);
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="粘入客户新发来的微信、输入“提醒我明天…”自动改排班，或追问细节…"
                    aria-label="发消息给小汐自动处理"
                    className="min-h-[42px] flex-1 rounded-2xl border border-zinc-200 bg-zinc-50/80 px-4 py-2 text-[13.5px] text-zinc-900 outline-none transition-colors focus:border-zinc-900 focus:bg-white"
                  />
                  <button
                    type="submit"
                    disabled={!chatInput.trim() || isAnsweringChat}
                    aria-label="发送"
                    className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-2xl bg-zinc-900 text-white transition-all hover:bg-zinc-800 active:scale-95 disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-400"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </form>
              </div>
            </div>
          </main>

          {/* 右侧焦点画布：桌面（lg >= 1024px）常驻分栏；手机（< 1024px）仅挂载单实例 Bottom Sheet */}
          {isDesktopLg ? (
            <aside
              aria-label="焦点工作画布"
              className="h-[calc(100dvh-3.5rem)] w-[470px] shrink-0 border-l border-zinc-200/80 bg-white 2xl:w-[530px]"
            >
              {renderCanvasBody()}
            </aside>
          ) : (
            mobileSheetOpen && (
              <div
                onClick={() => setMobileSheetOpen(false)}
                className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-[1px]"
              >
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label="移动焦点工作卡"
                  onClick={(e) => e.stopPropagation()}
                  className="flex h-[84dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl"
                >
                  <div className="flex justify-center pt-2">
                    <span className="h-1.5 w-10 rounded-full bg-zinc-300" />
                  </div>
                  <div className="min-h-0 flex-1">{renderCanvasBody()}</div>
                </div>
              </div>
            )
          )}
        </div>

        {toastMsg && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none fixed bottom-20 left-1/2 z-50 flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-2xl bg-zinc-900 px-4 py-2.5 text-xs font-medium text-white shadow-xl"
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
    </>
  );
}
