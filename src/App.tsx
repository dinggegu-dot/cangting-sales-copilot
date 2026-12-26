import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AnimatePresence,
  LayoutGroup,
  MotionConfig,
  motion,
  useDragControls,
  useMotionValue,
  useTransform,
} from 'framer-motion';
import {
  ArrowLeft,
  ArrowUpRight,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Flame,
  Mic,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import { callOpenAiCompatibleChat, type LlmConfig } from './ai/llmClient';
import { buildDraftPolishPrompt } from './ai/prompts';
import { BridgeSampleWidget } from './components/BridgeSampleWidget';
import { ByokModal } from './components/ByokModal';
import { ChaosToOrderStage } from './components/ChaosToOrderStage';
import { DesignDrawer } from './components/DesignDrawer';
import { DualLaneCalendarCanvas } from './components/DualLaneCalendarCanvas';
import { FocusedActionCanvas } from './components/FocusedActionCanvas';
import { MultimodalDropModal } from './components/MultimodalDropModal';
import { PrintOnlyBridgeSheet } from './components/PrintOnlyBridgeSheet';
import { RawDossierDrawer } from './components/RawDossierDrawer';
import { ReviewerFloatingPod } from './components/ReviewerFloatingPod';
import {
  TriageInlineCard,
  type ArchitectureXrayInfo,
  type RolePersonaBrief,
} from './components/TriageInlineCard';
import { SCENE_A_EVIDENCE, SCENE_A_ZHOU_LANDMINES } from './data/sceneA';
import { SCENE_B_EVIDENCE, SCENE_B_HE_LANDMINES } from './data/sceneB';
import {
  EVIDENCE_INDEX,
  QIU_LANDMINE_PRESETS,
  SCENE_META,
} from './data/sceneC';
import { CASE_BUNDLES, CASE_ORDER, MASTER_SCHEDULE_ITEMS } from './data/scheduleData';
import {
  PRICE_SLOT_TOKEN,
  composeBridgeHePrivateQuote,
  composeBridgeSampleCoverNote,
  composeHeReservoirDraft,
  composeQiuDraft,
  composeReservoirInternalDraft,
  composeTangStudentDraft,
  composeWeiEngineeringDraft,
  composeYanCommercePingDraft,
  composeZhouGroupQuoteDraft,
  computeSceneACrmDiffs,
  computeSceneBCrmDiffs,
  computeSceneCCrmDiffs,
  isValidPositivePrice,
} from './engine/draftComposer';
import {
  evaluateDynamicRedlines,
  parseFreeformSalesChaosDualEngine,
} from './engine/freeformTriageEngine';
import {
  checkBridgeHeQuoteGuardrails,
  checkBridgeSampleGuardrails,
  checkHeReservoirGuardrails,
  checkQiuGuardrails,
  checkReservoirInternalGuardrails,
  checkTangStudentGuardrails,
  checkWeiEngineeringGuardrails,
  checkYanPingGuardrails,
  checkZhouQuoteGuardrails,
} from './engine/guardrails';
import {
  INITIAL_LIVE_MUTATIONS,
  tryApplyLiveSalesMutation,
} from './engine/liveMutationEngine';
import type {
  ActionItemId,
  BridgeSampleConfig,
  EvidenceRef,
  FreeformTriageTask,
  GuardrailRuleResult,
  LiveContextMutations,
  ProjectCaseId,
  SourceType,
  TriageTier,
} from './types/copilot';
import {
  RollingCounter,
  SlidingTabButton,
  SmoothExpand,
  SpringMorphContent,
  TactileProgressRing,
} from './ui/MotionPrimitives';
import {
  EASE_STAGE,
  SPRING_LAYOUT,
  SPRING_MODAL,
  SPRING_SHEET,
  smoothScrollToElement,
} from './ui/motionTokens';

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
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

type CompanionTab = 'calendar' | 'dossier';

interface LiveFeedReceipt {
  id: string;
  title: string;
  steps: string[];
  showCalendarJump?: boolean;
}

interface UnifiedQueueEntry {
  id: string;
  isFreeform: boolean;
  freeformTask?: FreeformTriageTask;
  builtinId?: ActionItemId;
  tier: TriageTier;
  projectTag: string;
  title: string;
  deadline: string;
  whyRankedHere: string;
  personaBrief: RolePersonaBrief;
  redlineCount: number;
  status: 'done' | 'blocked_taboo' | 'waiting_colleague' | 'ready';
  keyEvidence?: EvidenceRef;
  waitingColleagueHint?: string;
  xrayInfo: ArchitectureXrayInfo;
}

const TIER_SORT_WEIGHT: Record<TriageTier, number> = {
  fire_first: 1,
  quick_win: 2,
  redline_core: 3,
  waiting_unlock: 4,
};

const TIER_SECTION_LABELS: Record<TriageTier, { heading: string; sub: string }> = {
  fire_first: {
    heading: '01 · 赶 18:00 同事下班前先点火',
    sub: '你只需 10 秒把球踢出去，让商务与工程先查起来，避免卡死后续对外报价',
  },
  quick_win: {
    heading: '02 · 客户微信正催 · 零依赖秒清',
    sub: '不依赖内部回音，小汐已把成品备好，15 秒发走直接减负',
  },
  redline_core: {
    heading: '03 · 关键交付与报价核发（动态红线护航）',
    sub: '杂活清完定下心，核对一眼人物禁忌与底价即可稳妥发出',
  },
  waiting_unlock: {
    heading: '04 · 等内部核价回音自动唤醒',
    sub: '暂缺商务核定底价，上方闫姐回执到达后自动填价并升入可发队列',
  },
};

export default function App() {
  // 开场舞台状态（支持 ?desk=1 直达分诊台；默认先呈现 5 秒“三摊乱麻 -> 理序”因果开场）
  const [stage, setStage] = useState<'chaos_intro' | 'triage_desk'>(() => {
    if (typeof window !== 'undefined' && window.location.search.includes('desk=1')) {
      return 'triage_desk';
    }
    return 'chaos_intro';
  });

  const [expandedId, setExpandedId] = useState<string | null>('relay-yan');
  const [architectureXray, setArchitectureXray] = useState(false);

  // 多模态投递弹窗（语音口述 + .docx/.xlsx 真文件解包 + 自由随记）
  const [dropModalOpen, setDropModalOpen] = useState(false);
  const [pendingDroppedFile, setPendingDroppedFile] = useState<File | null>(null);
  const [isParsingChaos, setIsParsingChaos] = useState(false);
  const [freeformTasks, setFreeformTasks] = useState<FreeformTriageTask[]>([]);
  const [recentReceipt, setRecentReceipt] = useState<LiveFeedReceipt | null>(null);

  // 动态上下文变更
  const [mutations, setMutations] = useState<LiveContextMutations>(INITIAL_LIVE_MUTATIONS);

  // 右侧伴随画布（双泳道周历 & 录音四源原材 / 手机半屏 Sheet）
  const [companionTab, setCompanionTab] = useState<CompanionTab>('calendar');
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  // 排班锁档、CRM 同步与内部同事企微回执状态
  const [confirmedSchedules, setConfirmedSchedules] =
    useState<Record<string, boolean>>(INITIAL_SCHEDULE_CONFIRMS);
  const [crmSyncedMap, setCrmSyncedMap] = useState<Record<ProjectCaseId, boolean>>({
    sceneC: false,
    sceneB: false,
    sceneA: false,
  });
  const [expandedCrmCase, setExpandedCrmCase] = useState<ProjectCaseId | null>(null);
  const [completedActions, setCompletedActions] = useState<Record<string, boolean>>({});
  const [yanReplied, setYanReplied] = useState(false);
  const [weiReplied, setWeiReplied] = useState(false);
  const [rdReplied, setRdReplied] = useState(false);
  const [justUnlockedIds, setJustUnlockedIds] = useState<Record<string, boolean>>({});
  const unlockTimerRef = useRef<number | null>(null);
  const scrollTimerRef = useRef<number | null>(null);
  const pendingScrollCardRef = useRef<string | null>(null);
  const sheetCloseBtnRef = useRef<HTMLButtonElement | null>(null);
  const sheetPrevFocusRef = useRef<HTMLElement | null>(null);
  const wasSheetOpenRef = useRef(false);
  const sheetDragControls = useDragControls();
  const sheetDismissPx =
    typeof window !== 'undefined' ? Math.round(window.innerHeight * 0.86) : 680;
  const sheetY = useMotionValue(sheetDismissPx);
  const sheetBackdropOpacity = useTransform(sheetY, [0, 420], [1, 0]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (unlockTimerRef.current !== null) window.clearTimeout(unlockTimerRef.current);
      if (scrollTimerRef.current !== null) window.clearTimeout(scrollTimerRef.current);
    };
  }, []);

  /* ---------- 对内点火 & 三案待发草稿状态 ---------- */
  const [yanPingDraft, setYanPingDraft] = useState(() => composeYanCommercePingDraft());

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
  const [evidenceJumpSeq, setEvidenceJumpSeq] = useState(0);
  const [activeEvidence, setActiveEvidence] = useState<EvidenceRef | null>(null);
  const [showResolvedAsr, setShowResolvedAsr] = useState(true);

  // 说明抽屉、零风险 BYOK 弹窗与轻提示
  const [designOpen, setDesignOpen] = useState(false);
  const [byokOpen, setByokOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // BYOK 配置（仅保存在当前标签页 React 内存）
  const [llmConfig, setLlmConfig] = useState<LlmConfig>({
    baseUrl: 'https://api.deepseek.com/v1',
    apiKey: '',
    model: 'deepseek-chat',
  });
  const [polishingId, setPolishingId] = useState<string | null>(null);
  const [polishErrors, setPolishErrors] = useState<Record<string, string | null>>({});

  const showToast = (msg: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToastMsg(msg);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 2800);
  };

  /* ---------- 实时护栏计算 ---------- */
  const yanRules = useMemo(() => checkYanPingGuardrails(yanPingDraft), [yanPingDraft]);
  const cQiuRules = useMemo(() => checkQiuGuardrails(cQiuDraft), [cQiuDraft]);
  const cHeRules = useMemo(
    () => checkHeReservoirGuardrails(cHeDraft, cPriceWan, cSplitClearing),
    [cHeDraft, cPriceWan, cSplitClearing],
  );
  const cInternalBaseRules = useMemo(
    () => checkReservoirInternalGuardrails(cInternalDraft),
    [cInternalDraft],
  );
  const effectiveCInternalRules = useMemo(() => {
    if (!mutations.reservoirDepthMeters) return cInternalBaseRules;
    return cInternalBaseRules.map((r) =>
      r.ruleId === 'internal-honest-depth-gap'
        ? { ...r, passed: cInternalDraft.includes(mutations.reservoirDepthMeters!) }
        : r,
    );
  }, [cInternalBaseRules, cInternalDraft, mutations.reservoirDepthMeters]);

  const bSampleRules = useMemo(() => checkBridgeSampleGuardrails(bSampleConfig), [bSampleConfig]);
  const bHeQuoteRules = useMemo(
    () => checkBridgeHeQuoteGuardrails(bHeQuoteDraft, bSinglePriceWan),
    [bHeQuoteDraft, bSinglePriceWan],
  );
  const bCoverNote = useMemo(() => composeBridgeSampleCoverNote(bSampleConfig), [bSampleConfig]);

  const aWeiRules = useMemo(() => checkWeiEngineeringGuardrails(aWeiDraft), [aWeiDraft]);
  const aTangRules = useMemo(() => checkTangStudentGuardrails(aTangDraft), [aTangDraft]);
  const aZhouRules = useMemo(
    () => checkZhouQuoteGuardrails(aZhouDraft, aSplitUnit, aUnitPriceWan),
    [aZhouDraft, aSplitUnit, aUnitPriceWan],
  );

  const cCrmDiffs = useMemo(
    () => computeSceneCCrmDiffs(cSplitClearing, cPriceWan, mutations.reservoirDepthMeters),
    [cSplitClearing, cPriceWan, mutations.reservoirDepthMeters],
  );
  const bCrmDiffs = useMemo(
    () => computeSceneBCrmDiffs(bSinglePriceWan, bSampleConfig, mutations.bridgeSonarConfirmed),
    [bSinglePriceWan, bSampleConfig, mutations.bridgeSonarConfirmed],
  );
  const aCrmDiffs = useMemo(
    () => computeSceneACrmDiffs(aSplitUnit, aUnitPriceWan, mutations.labExactDateConfirmed),
    [aSplitUnit, aUnitPriceWan, mutations.labExactDateConfirmed],
  );

  const bridgePdfFixed =
    Boolean(completedActions['b-sample']) && bSampleConfig.orientationMode === 'landscape_fixed';

  useEffect(() => {
    const pendingTail = '我已记进北洄河项目，调好 A4 横版后单独发您 PDF。';
    const fixedTail = '我已调成 A4 横版防裁切 PDF，在北洄河项目那边单独发您。';
    setCHeDraft((prev) =>
      bridgePdfFixed ? prev.replace(pendingTail, fixedTail) : prev.replace(fixedTail, pendingTail),
    );
  }, [bridgePdfFixed]);

  /* ---------- 价格回填更新器（保留手改正文） ---------- */
  const applyVerifiedBridgePrice = (nextVal: string) => {
    setBHeQuoteDraft((prev) => replacePriceTokenPreservingEdits(prev, bSinglePriceWan, nextVal));
    setBSinglePriceWan(nextVal);
  };

  const applyVerifiedReservoirPrice = (nextVal: string) => {
    setCHeDraft((prev) => replacePriceTokenPreservingEdits(prev, cPriceWan, nextVal));
    setCPriceWan(nextVal);
  };

  const applyVerifiedLabUnitPrice = (nextVal: string) => {
    setAZhouDraft((prev) => replacePriceTokenPreservingEdits(prev, aUnitPriceWan, nextVal));
    setAUnitPriceWan(nextVal);
  };

  /* ---------- 对内同事企微回执触发器 ---------- */
  const triggerYanRelayUnlock = () => {
    const newlyUnlocked: Record<string, boolean> = {};
    if (!isValidPositivePrice(bSinglePriceWan)) {
      applyVerifiedBridgePrice('3.8');
      newlyUnlocked['b-he-quote'] = true;
    }
    if (!isValidPositivePrice(cPriceWan)) {
      applyVerifiedReservoirPrice('4.8');
      newlyUnlocked['c-he'] = true;
    }
    if (!isValidPositivePrice(aUnitPriceWan)) {
      applyVerifiedLabUnitPrice('21.5');
      newlyUnlocked['a-zhou'] = true;
    }
    setYanReplied(true);

    if (Object.keys(newlyUnlocked).length > 0) {
      setJustUnlockedIds(newlyUnlocked);
      if (unlockTimerRef.current !== null) window.clearTimeout(unlockTimerRef.current);
      unlockTimerRef.current = window.setTimeout(() => {
        setJustUnlockedIds({});
        unlockTimerRef.current = null;
      }, 4500);
    }
  };

  const triggerWeiRelayUnlock = () => {
    setConfirmedSchedules((p) => ({ ...p, 'sch-a-loaner-1228': true }));
    setWeiReplied(true);
  };

  const triggerRdRelayUnlock = () => {
    setConfirmedSchedules((p) => ({ ...p, 'sch-c-post-newyear': true }));
    setRdReplied(true);
  };

  // 防抢焦可中断视口跟随：仅当目标卡落在舒适可视区之外时平滑对齐，用户滚轮/触控 0ms 夺回控制权
  const scrollCardIntoComfortableView = (targetId: string, delayMs = 130) => {
    if (scrollTimerRef.current !== null) {
      window.clearTimeout(scrollTimerRef.current);
    }
    scrollTimerRef.current = window.setTimeout(() => {
      scrollTimerRef.current = null;
      const el = document.getElementById(`triage-card-${targetId}`);
      if (!el) return;
      smoothScrollToElement(el, {
        mode: 'comfortable',
        topMargin: 18,
        bottomMargin: 110,
        durationMs: 250,
      });
    }, delayMs);
  };

  const focusAndScrollToCard = (targetId: string) => {
    setMobileSheetOpen(false);
    setExpandedId(targetId);
    if ( typeof document !== 'undefined' && !document.getElementById('triage-queue-list')) {
      pendingScrollCardRef.current = targetId;
      setStage('triage_desk');
      return;
    }
    setStage('triage_desk');
    scrollCardIntoComfortableView(targetId, 130);
  };

  /* ---------- 构建全景四顺位智能分诊队列 ---------- */
  const classifyBuiltinStatus = (
    id: ActionItemId,
    rules: GuardrailRuleResult[],
    priceValue?: string,
  ): 'done' | 'blocked_taboo' | 'waiting_colleague' | 'ready' => {
    if (completedActions[id]) return 'done';
    const blocks = rules.filter((r) => !r.passed && r.severity === 'block');
    if (blocks.length === 0) return 'ready';
    const waitingPriceOnly =
      priceValue !== undefined &&
      !isValidPositivePrice(priceValue) &&
      blocks.every((r) => r.ruleId.includes('price'));
    return waitingPriceOnly ? 'waiting_colleague' : 'blocked_taboo';
  };

  const unifiedQueue: UnifiedQueueEntry[] = useMemo(() => {
    const freeformEntries: UnifiedQueueEntry[] = freeformTasks.map((ft) => {
      const rules = evaluateDynamicRedlines(
        ft.draft,
        ft.dynamicRedlines,
        ft.requiresPriceSlot,
        ft.verifiedPriceWan,
      );
      const blocks = rules.filter((r) => !r.passed && r.severity === 'block');
      const waitingPrice =
        ft.requiresPriceSlot &&
        !isValidPositivePrice(ft.verifiedPriceWan) &&
        blocks.every((r) => r.ruleId === 'dyn-price-slot-gate');

      const status: UnifiedQueueEntry['status'] = ft.completed
        ? 'done'
        : blocks.length === 0
          ? 'ready'
          : waitingPrice
            ? 'waiting_colleague'
            : 'blocked_taboo';

      return {
        id: ft.id,
        isFreeform: true,
        freeformTask: ft,
        tier: ft.triageTier,
        projectTag: ft.clientTitle,
        title: ft.title,
        deadline: ft.deadline,
        whyRankedHere: ft.whyRankedHere,
        personaBrief: {
          who: ft.clientTitle,
          roleTag: '现场新客户',
          stanceAndTaboo: `${ft.reconciliationNote}${
            ft.dynamicRedlines.length > 0
              ? ` ｜ 已自动挂载防爆红线：${ft.dynamicRedlines.map((r) => r.title.replace('动态红线：', '')).join('；')}`
              : ''
          }`,
        },
        redlineCount: ft.dynamicRedlines.length,
        status,
        keyEvidence: {
          id: `ev-${ft.id}`,
          caseId: 'sceneC',
          source: 'memo',
          targetId: 'c-memo-1',
          label: '新丢入原话',
          quote: ft.rawInput.slice(0, 120),
        },
        xrayInfo: {
          triageFormula: `阻塞识别(${ft.internalBlockerNote ? '含内部前置卡点' : '直接外部交付'}) × 红线数(${ft.dynamicRedlines.length}) → 归入 ${ft.triageTier}`,
          aiLayer:
            ft.engineUsed === 'deepseek_live'
              ? '自备 DeepSeek 实时 JSON 结构化分诊与禁忌抽取'
              : '本地零延迟语义分诊与否定禁令短语抽取引擎',
          codeGuardLayer: `动态编译 ${ft.dynamicRedlines.length} 条分句否定感知正则守卫，实时阻断违规词发送`,
          humanGate: '由销售最后核对动态红线盾牌与措辞后手动复制发出',
        },
      };
    });

    const bPriceReady = isValidPositivePrice(bSinglePriceWan);
    const cPriceReady = isValidPositivePrice(cPriceWan);
    const aPriceReady = isValidPositivePrice(aUnitPriceWan);

    const builtinEntries: UnifiedQueueEntry[] = [
      {
        id: 'relay-yan',
        isFreeform: false,
        builtinId: 'relay-yan',
        tier: 'fire_first',
        projectTag: '内部商务核价',
        title: '发商务闫姐 · 一次核清望桐单桥、砚湖单检与湾屿单套底价',
        deadline: '18:00 下班前',
        whyRankedHere: '仅需 10 秒发出，晚发闫姐下班将卡死下游 3 份客户报价',
        personaBrief: {
          who: '闫姐（沧汀商务核价负责人）',
          roleTag: '内部协同同事',
          stanceAndTaboo:
            '负责外地单趟出勤差旅与非标拆单底价核准。三单现场范围均较原项目卡缩水（两桥变单桥、16万泡沫挤出、48万拆单套），必须由闫姐定数，销售严禁凭印象乱报。',
        },
        redlineCount: 0,
        status: classifyBuiltinStatus('relay-yan', yanRules),
        keyEvidence: SCENE_B_EVIDENCE.tr1_0312,
        xrayInfo: {
          triageFormula: '阻塞下游数(3单) × 同事下班窗口(18:00) × 操作耗时(10s) = 全场最高优先级',
          aiLayer: '跨 A/B/C 三案自动聚合同类商务核价缺口，合并为 1 条不打扰同事的高效请示',
          codeGuardLayer: '核价回执未返回前，下游 3 张对外报价卡由代码门禁物理锁定防瞎编金额',
          humanGate: '商务闫姐人工拍板核定底价，销售确认后回填对外草稿',
        },
      },
      {
        id: 'a-wei',
        isFreeform: false,
        builtinId: 'a-wei',
        tier: 'fire_first',
        projectTag: '湾屿理工',
        title: '回工程魏巍 15:29 微信 · 说明同步实验并索取双固件时间戳样表 & 锁样机',
        deadline: '18:00 下班前',
        whyRankedHere: '接续阿巍 15:29 未回提问，先让他查双固件才能给博士生发样数据',
        personaBrief: {
          who: '魏巍（沧汀工程团队 · 管展会样机与水池原片）',
          roleTag: '内部协同同事',
          stanceAndTaboo:
            '15:29 在微信追问“他们具体做什么实验的？”尚未收到回复。需转译唐沐“IMU+水听器+视觉逐帧同步”需求，叮嘱剔除有人游泳画面，并预占 12/28 那周水池借测样机。',
        },
        redlineCount: 2,
        status: classifyBuiltinStatus('a-wei', aWeiRules),
        keyEvidence: SCENE_A_EVIDENCE.wxWei,
        xrayInfo: {
          triageFormula: '内部工程异步核查链路 + 解锁博士生周五午饭前样数据死线 → 优先点火',
          aiLayer: '自动将上午湾屿理工录音 [01:39] 实验细节桥接至下午 15:29 阿巍未回微信',
          codeGuardLayer: '校验必含“避开有人游泳视频”与“硬件采集端 vs 接收端时钟基准”核查项',
          humanGate: '工程团队确认样机排期与固件版本后锁档',
        },
      },
      {
        id: 'c-internal',
        isFreeform: false,
        builtinId: 'c-internal',
        tier: 'fire_first',
        projectTag: '砚湖水库',
        title: '发工具研发组 · 评估 S2 小机械爪靠近拦污栅“被子大缠绕物”安全边界',
        deadline: '今日下班前挂号',
        whyRankedHere: '研发评估最慢，先挂号并诚实标注水深缺口，守住周五拒保清杂底线',
        personaBrief: {
          who: '工具研发评估组 & 工程排期表',
          roleTag: '内部协同同事',
          stanceAndTaboo:
            '定制工具与高危水下清障须由研发评估边界。现场因“16万/16米”口误未拿到真实水深，且缠绕物如被子大带旧绳，严禁隐瞒水深缺口或替研发承诺可抓取。',
        },
        redlineCount: 2,
        status: classifyBuiltinStatus('c-internal', effectiveCInternalRules),
        keyEvidence: EVIDENCE_INDEX.tr0302,
        xrayInfo: {
          triageFormula: '高危工程风险前置评估 + 异步研发排期 → 内部点火优先',
          aiLayer: '从录音“16万/16米”口误中识别真实水深漏问缺口，自动写入待补参数',
          codeGuardLayer: '严禁把“16米”当已确认水深误报给研发（除非收到运行班最新实测水深变更）',
          humanGate: '研发工具组人工裁定机械爪安全边界，销售拒绝越界承诺包清杂',
        },
      },
      {
        id: 'b-sample',
        isFreeform: false,
        builtinId: 'b-sample',
        tier: 'quick_win',
        projectTag: '北洄河桥梁',
        title: '回贺旭（转交业主袁工） · 修复《望桐桥 P07 影像索引》A4 横版白牌 PDF',
        deadline: '17:33 刚跨单急催',
        whyRankedHere: '零外部依赖，已修好第 7 列打印裁切并支持视频跳帧，15 秒直接销账',
        personaBrief: {
          who: '贺旭（中间代理）转呈 → 袁工（澄浦市桥养中心 · 真业主）',
          roleTag: '真业主拍板人',
          stanceAndTaboo:
            '此表由代理贺旭拿去给业主袁工上例会：必须隐去沧汀公司名（白牌）、打上“样例”防误会未批先进场、严禁写病害等级评定结论（防卡死盖章），并切 A4 横版保住第 7 列「现场备注」。',
        },
        redlineCount: 4,
        status: classifyBuiltinStatus('b-sample', bSampleRules),
        keyEvidence: SCENE_B_EVIDENCE.wxHePdfClip,
        xrayInfo: {
          triageFormula: '外部实时催办 × 零外部阻塞 × 成品已就绪(15s可清) = 快赢秒清顺位',
          aiLayer: '从砚湖水库聊天中剥离北洄河串台急活，补齐许嘉禾 7 列表头与视频时间码跳帧索引',
          codeGuardLayer: '@media print A4 landscape 确定性排版 + 白牌去署名 + 禁写病害评定结论硬拦截',
          humanGate: '销售预览 7 列完整度与视频跳帧无误后导出 PDF 发送',
        },
      },
      {
        id: 'c-qiu',
        isFreeform: false,
        builtinId: 'c-qiu',
        tier: 'redline_core',
        projectTag: '砚湖水库',
        title: '发水库业主邱主任 · 周三调阅局部资料与现场配合人员清单',
        deadline: '明日下午前死线',
        whyRankedHere: '直面水库一号拍板人，含禁提钱/禁发公司介绍/禁要整套保密底片 3 条高压线',
        personaBrief: {
          who: '邱主任（砚湖水库运行中心 · 真业主拍板人）',
          roleTag: '真业主拍板人',
          stanceAndTaboo:
            '体制内严谨业主，当场表态“16万没听过、一码归一码”，反感销售发宣传介绍，且明确资料室整套底片严禁外发（只能进场当天开门当面核对）；周四交接班短会已让你免跑。',
        },
        redlineCount: 3,
        status: classifyBuiltinStatus('c-qiu', cQiuRules),
        keyEvidence: EVIDENCE_INDEX.wxQiu4,
        xrayInfo: {
          triageFormula: '甲方一号位拍板人 × 3 条致命红线 × 明日硬死线 = 高红线核心核发顺位',
          aiLayer: '综合录音与 17:18 微信，将“索要旧片”转化为“进场当天资料室开门当面核对”得体话术',
          codeGuardLayer: '分句否定剥离正则引擎：放行“不发公司介绍”，毫秒级阻断任何价格数字或索要整套底片',
          humanGate: '销售亲自审定对体制内业主的分寸措辞后发出',
        },
      },
      {
        id: 'a-tang',
        isFreeform: false,
        builtinId: 'a-tang',
        tier: 'redline_core',
        projectTag: '湾屿理工',
        title: '发唐沐博士 · 无烧字纯净双流对比 + 25fps 硬件时间戳 CSV & Python 脚本',
        deadline: '周五午饭前',
        whyRankedHere: '技术成单生死线：先让他用 Python 跑通逐帧对齐，下周水池借测才发车',
        personaBrief: {
          who: '唐沐（湾屿理工海洋实验室博士生 · 实验代码把关人）',
          roleTag: '科研实验方',
          stanceAndTaboo:
            '做惯导+水听器+水下相机同步算法。痛恨微信压缩画质、痛恨右下角时间和深度烧死在画面上遮挡标定板；急需几行硬件曝光微秒时间戳样数据先写 Python 脚本。',
        },
        redlineCount: 2,
        status: classifyBuiltinStatus('a-tang', aTangRules),
        keyEvidence: SCENE_A_EVIDENCE.tr0122,
        xrayInfo: {
          triageFormula: '科研技术验证前置条件（跑通脚本才借测水池） → 核心技术交付顺位',
          aiLayer: '理解“要这个钟但不要印在画上”，生成双流分离方案与 25fps 微秒时间戳验证代码',
          codeGuardLayer: '防微信直传压缩画质提醒 + 6 帧连续 40ms 步进确定性 CSV 文件生成',
          humanGate: '确认阿巍固件核查回执后发送给博士生试跑',
        },
      },
      {
        id: 'a-zhou',
        isFreeform: false,
        builtinId: 'a-zhou',
        tier: aPriceReady ? 'redline_core' : 'waiting_unlock',
        projectTag: '湾屿理工',
        title: '发周岚老师课题组群 · 1主+二号机单列拆单报价（避开 48 万单一来源线）',
        deadline: '发小海豹头像群',
        whyRankedHere: aPriceReady
          ? '闫姐已回单套核定价 21.5 万，拆单与无加密校验通过，可直接发群'
          : '待闫姐核定单套科研价（点上方内部点火后自动填入 21.5 万唤醒）',
        personaBrief: {
          who: '周岚老师（湾屿理工课题负责人 PI · 经费审批拍板人）',
          roleTag: '真业主拍板人',
          stanceAndTaboo:
            '48 万是实验室买外部相机+标定架+隔振台的总预算！严禁开 48 万双机整单（会被学校财务追问单一来源采购），必须拆为 1 套主报 + 二号机单列选配；发群文件严禁设加密压缩包。',
        },
        redlineCount: 3,
        status: classifyBuiltinStatus('a-zhou', aZhouRules, aUnitPriceWan),
        keyEvidence: SCENE_A_EVIDENCE.tr0502,
        waitingColleagueHint: '需先向商务闫姐核定高校科研 1 套标准包价格（严禁按原卡 48 万直接报）',
        xrayInfo: {
          triageFormula: '含商务核价前置依赖 + 高校财务单一来源审计致命红线 → 核价解锁后升入核心核发',
          aiLayer: '修正便签错字“发群李→发群里”，拆分为 1 套主报 + 二号机独立选配单列',
          codeGuardLayer: '硬拦截“48万整单”与“加密压缩包/解压密码”，数值边界正则锁定核定单价',
          humanGate: '商务核价 + 销售确认拆单结构后发入课题组微信群',
        },
      },
      {
        id: 'b-he-quote',
        isFreeform: false,
        builtinId: 'b-he-quote',
        tier: bPriceReady ? 'redline_core' : 'waiting_unlock',
        projectTag: '北洄河桥梁',
        title: '私发代理贺旭 · 望桐单桥巡查底价 + 沅砺自购 S2 报价（与袁工彻底隔离）',
        deadline: '核价后私信单发',
        whyRankedHere: bPriceReady
          ? '闫姐已回单桥含差旅价 3.8 万，渠道底价隔离锁已就绪，可私发贺旭'
          : '待闫姐核定“两桥变单桥+差旅”底价（点上方内部点火后自动填入 3.8 万唤醒）',
        personaBrief: {
          who: '贺旭（沅砺工程服务公司工程部 · 中间渠道代理商）',
          roleTag: '中间渠道代理',
          stanceAndTaboo:
            '赚中间服务差价且打算以后自己买一台 S2 干活。单桥渠道底价与 S2 整机采购价必须抬头单开「沅砺工程」私发贺旭本人，绝对不能混进给业主袁工的任何文档里！',
        },
        redlineCount: 3,
        status: classifyBuiltinStatus('b-he-quote', bHeQuoteRules, bSinglePriceWan),
        keyEvidence: SCENE_B_EVIDENCE.tr2_0158,
        waitingColleagueHint: '原 6.8 万是两座桥未含差旅粗估；需先找闫姐核准单跑望桐桥 1 座含差旅底价',
        xrayInfo: {
          triageFormula: '前置依赖闫姐单桥差旅核价 → 未核价前自动挂起不占视线，核价回执到达即刻唤醒',
          aiLayer: '识别渠道代理“按次服务给业主 + 自购机器留后路”双重意图，保留历史 6.8 万背景对比',
          codeGuardLayer: '渠道底价隔离锁（严禁混入袁工文件）+ 局部最后槽位替换算法（绝不误改历史 6.8 万描述）',
          humanGate: '销售确认抬头为「沅砺工程」且与袁工文档完全隔离后私信发送',
        },
      },
      {
        id: 'c-he',
        isFreeform: false,
        builtinId: 'c-he',
        tier: cPriceReady ? 'redline_core' : 'waiting_unlock',
        projectTag: '砚湖水库',
        title: '回代理贺旭 · 砚湖一期单坝检概算（清杂留空拒保）+ 核对维修框架清单',
        deadline: '周五 12:00 前',
        whyRankedHere: cPriceReady
          ? '闫姐已回单坝检价 4.8 万，死守清杂留空不打包红线，可提前回贺旭'
          : '待闫姐核定一期迎水面接缝单检底价（点上方内部点火后自动填入 4.8 万唤醒）',
        personaBrief: {
          who: '贺旭（沅砺工程 · 砚湖项目同渠道代理商，周五下午外出）',
          roleTag: '中间渠道代理',
          stanceAndTaboo:
            '原口头估 16 万想把查坝和清杂一次打包走维修框架，但业主邱主任不认。回复贺旭必须把「清杂项留空拒保」（防小夹爪挂死脐带缆），并请他发维修框架清单核实名目。',
        },
        redlineCount: 3,
        status: classifyBuiltinStatus('c-he', cHeRules, cPriceWan),
        keyEvidence: EVIDENCE_INDEX.wxHe12,
        waitingColleagueHint: '原卡 16 万泡沫已挤出；需先找闫姐核准仅一期迎水面接缝单检概算',
        xrayInfo: {
          triageFormula: '周五中午前死线 + 依赖商务核价 → 核价回执到达后自动推入待发队列',
          aiLayer: '结合贺旭“实在估不了先空着”微信与邱主任一码归一码态度，拆出清杂并追问维修框架清单',
          codeGuardLayer: '硬拦截“打包试抓/保证清干净”工程越界承诺 + 核价槽防子串篡改正则门禁',
          humanGate: '销售在清杂风险与商务底价双重确认后发给渠道商',
        },
      },
    ];

    const all = [...freeformEntries, ...builtinEntries];

    return all.sort((a, b) => {
      const aDone = a.status === 'done' ? 1 : 0;
      const bDone = b.status === 'done' ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;
      if (a.isFreeform !== b.isFreeform && aDone === 0) {
        return a.isFreeform ? -1 : 1;
      }
      return TIER_SORT_WEIGHT[a.tier] - TIER_SORT_WEIGHT[b.tier];
    });
  }, [
    freeformTasks,
    completedActions,
    yanRules,
    aWeiRules,
    effectiveCInternalRules,
    bSampleRules,
    cQiuRules,
    aTangRules,
    aZhouRules,
    bHeQuoteRules,
    cHeRules,
    bSinglePriceWan,
    cPriceWan,
    aUnitPriceWan,
  ]);

  const pendingEntries = useMemo(
    () => unifiedQueue.filter((e) => e.status !== 'done'),
    [unifiedQueue],
  );
  const doneEntries = useMemo(
    () => unifiedQueue.filter((e) => e.status === 'done'),
    [unifiedQueue],
  );
  const fireFirstPending = useMemo(
    () => pendingEntries.filter((e) => e.tier === 'fire_first'),
    [pendingEntries],
  );

  // 按四顺位分组待办列表，视觉层级井井有条、一目了然
  const groupedPendingTiers = useMemo(() => {
    const order: TriageTier[] = ['fire_first', 'quick_win', 'redline_core', 'waiting_unlock'];
    return order
      .map((tier) => ({
        tier,
        meta: TIER_SECTION_LABELS[tier],
        items: pendingEntries.filter((e) => e.tier === tier),
      }))
      .filter((g) => g.items.length > 0);
  }, [pendingEntries]);

  /* ---------- 完成当前卡片并顺滑推进至下一急件 ---------- */
  const copyToClipboardSafe = async (text?: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // ignore clipboard restriction
    }
  };

  const advanceToNextPendingAfter = (justCompletedId: string) => {
    const currentIdx = unifiedQueue.findIndex((item) => item.id === justCompletedId);
    const afterList =
      currentIdx >= 0
        ? [...unifiedQueue.slice(currentIdx + 1), ...unifiedQueue.slice(0, currentIdx)]
        : unifiedQueue;
    const nextCandidate = afterList.find(
      (item) => item.id !== justCompletedId && item.status !== 'done',
    );
    const nextId = nextCandidate ? nextCandidate.id : null;
    setExpandedId(nextId);
    if (nextId) {
      window.requestAnimationFrame(() => {
        document.getElementById(`triage-hdr-${nextId}`)?.focus({ preventScroll: true });
      });
      scrollCardIntoComfortableView(nextId, 140);
    }
  };

  const handleToggleCompleteBuiltin = async (id: ActionItemId, copyText?: string) => {
    const wasDone = Boolean(completedActions[id]);
    if (wasDone) {
      setCompletedActions((p) => ({ ...p, [id]: false }));
      setExpandedId(id);
      showToast('已撤回办结状态，可继续编辑');
      return;
    }

    await copyToClipboardSafe(copyText);
    setCompletedActions((p) => ({ ...p, [id]: true }));

    if (id === 'relay-yan') {
      triggerYanRelayUnlock();
      showToast('已收到闫姐企微核价回执，3 份客户报价单已自动填价解锁！');
    } else if (id === 'a-wei') {
      triggerWeiRelayUnlock();
      showToast('已收到阿巍企微回执：25fps CSV 样表已就绪，12/28 样机已预占！');
    } else if (id === 'c-internal') {
      triggerRdRelayUnlock();
      showToast('工具研发组已回执确认清杂拒保边界！');
    } else {
      showToast('已复制成品并归档，自动展开下一顺位急件');
    }

    advanceToNextPendingAfter(id);
  };

  const handleBatchFireAllInternal = async () => {
    const combinedText = [yanPingDraft, aWeiDraft, cInternalDraft].join('\n\n---\n\n');
    await copyToClipboardSafe(combinedText);

    setCompletedActions((p) => ({
      ...p,
      'relay-yan': true,
      'a-wei': true,
      'c-internal': true,
    }));
    triggerYanRelayUnlock();
    triggerWeiRelayUnlock();
    triggerRdRelayUnlock();

    const nextExternal = unifiedQueue.find(
      (item) =>
        item.id !== 'relay-yan' &&
        item.id !== 'a-wei' &&
        item.id !== 'c-internal' &&
        item.status !== 'done',
    );
    focusAndScrollToCard(nextExternal ? nextExternal.id : 'b-sample');
    showToast('3 条下班前同事协同已全部发出，闫姐核价与阿巍样表已回填到位！');
  };

  const handleQuickFireYanOnly = () => {
    setCompletedActions((p) => ({ ...p, 'relay-yan': true }));
    triggerYanRelayUnlock();
    showToast('已收到闫姐核价回执并自动填入底价！');
  };

  /* ---------- 多模态投递处理（语音/真Word/真Excel/自由随记/突发微信） ---------- */
  const handleDropChaosSubmit = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || isParsingChaos) return;

    setStage('triage_desk');

    const liveMutation = tryApplyLiveSalesMutation(text, mutations);
    if (liveMutation) {
      setMutations(liveMutation.nextMutations);
      const reopenedIds: ActionItemId[] = [];

      if (liveMutation.nextMutations.reservoirDepthMeters !== mutations.reservoirDepthMeters) {
        const m = liveMutation.nextMutations.reservoirDepthMeters;
        setCQiuDraft(composeQiuDraft(m));
        setCInternalDraft(composeReservoirInternalDraft(cSplitClearing, m));
        setCHeDraft(composeHeReservoirDraft(cSplitClearing, cPriceWan, bridgePdfFixed, m));
        reopenedIds.push('c-internal', 'c-qiu', 'c-he');
      }
      if (liveMutation.nextMutations.bridgeSonarConfirmed !== mutations.bridgeSonarConfirmed) {
        setBHeQuoteDraft(
          composeBridgeHePrivateQuote(
            bSinglePriceWan,
            liveMutation.nextMutations.bridgeSonarConfirmed,
          ),
        );
        reopenedIds.push('b-he-quote');
      }
      if (liveMutation.nextMutations.labExactDateConfirmed !== mutations.labExactDateConfirmed) {
        setAWeiDraft(composeWeiEngineeringDraft(liveMutation.nextMutations.labExactDateConfirmed));
        reopenedIds.push('a-wei');
      }

      if (reopenedIds.length > 0) {
        setCompletedActions((prev) => {
          const copy = { ...prev };
          for (const rid of reopenedIds) {
            if (copy[rid]) copy[rid] = false;
          }
          return copy;
        });
      }

      setRecentReceipt({
        id: `rcpt-${Date.now()}`,
        title: '已根据最新动态同步更新排班周历与待发草稿',
        steps: liveMutation.mutationsApplied,
        showCalendarJump: liveMutation.openCanvasTab === 'calendar',
      });
      if (liveMutation.openActionId) {
        focusAndScrollToCard(liveMutation.openActionId);
      }
      if (liveMutation.openCanvasTab === 'calendar') {
        setCompanionTab('calendar');
      }
      showToast('排班周历与关联草稿已同步更新');
      return;
    }

    setIsParsingChaos(true);
    try {
      const { task, fallbackWarning } = await parseFreeformSalesChaosDualEngine(text, llmConfig);
      setFreeformTasks((prev) => [task, ...prev]);
      if (task.calendarEvent) {
        setMutations((prev) => ({
          ...prev,
          customEvents: [...prev.customEvents, task.calendarEvent!],
        }));
      }
      focusAndScrollToCard(task.id);
      setRecentReceipt({
        id: `rcpt-${task.id}`,
        title:
          task.engineUsed === 'deepseek_live'
            ? `已通过 ${llmConfig.model} 完成新碎片分诊与红线编译`
            : '已完成新碎片分诊排序与动态红线编译',
        steps: [
          `分诊位置：${task.whyRankedHere}`,
          `动态红线：已编译 ${task.dynamicRedlines.length} 条专属防爆规则（可在展开卡内点“试一下踩雷拦截”验证）`,
          `日程同步：已排入双泳道周历（${task.deadline}）`,
          ...(fallbackWarning ? [`注：${fallbackWarning}`] : []),
        ],
      });
      showToast(`已生成「${task.clientTitle}」待办卡并开启 ${task.dynamicRedlines.length} 条红线防护`);
    } finally {
      setIsParsingChaos(false);
    }
  };

  /* ---------- 原话溯源跳转 ---------- */
  const handleSelectEvidence = (ev: EvidenceRef) => {
    setDossierCaseId(ev.caseId);
    setDossierSource(ev.source);
    setHighlightedTargetId(ev.targetId);
    setEvidenceJumpSeq((s) => s + 1);
    setActiveEvidence(ev);
    setCompanionTab('dossier');
    if (!isDesktopLg || stage === 'chaos_intro') {
      setMobileSheetOpen(true);
    }
  };

  const handleInspectRawFromIntro = (caseId: ProjectCaseId, source: SourceType) => {
    setDossierCaseId(caseId);
    setDossierSource(source);
    setHighlightedTargetId(null);
    setActiveEvidence(null);
    setCompanionTab('dossier');
    setMobileSheetOpen(true);
  };

  /* ---------- 可选实时 AI 微调单张草稿 ---------- */
  const runAiPolish = async (params: {
    id: string;
    recipientDesc: string;
    hardRulesDesc: string;
    currentDraft: string;
    instruction: string;
    verifiedPriceWan?: string;
    applyDraft: (next: string) => void;
  }) => {
    setPolishingId(params.id);
    setPolishErrors((p) => ({ ...p, [params.id]: null }));
    try {
      const prompt = buildDraftPolishPrompt(params);
      const nextText = await callOpenAiCompatibleChat({
        config: llmConfig,
        system: prompt.system,
        user: prompt.user,
      });
      params.applyDraft(nextText);
      showToast('已完成语气微调（仍受红线护栏实时守护）');
    } catch (err) {
      setPolishErrors((p) => ({
        ...p,
        [params.id]: err instanceof Error ? err.message : '调用异常，已保留原草稿',
      }));
    } finally {
      setPolishingId(null);
    }
  };

  /* ---------- 重置全部演示状态 ---------- */
  const handleResetAll = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setExpandedId('relay-yan');
    setDropModalOpen(false);
    setFreeformTasks([]);
    setRecentReceipt(null);
    setYanReplied(false);
    setWeiReplied(false);
    setRdReplied(false);
    setJustUnlockedIds({});
    setMutations(INITIAL_LIVE_MUTATIONS);
    setCompanionTab('calendar');
    setMobileSheetOpen(false);
    setConfirmedSchedules(INITIAL_SCHEDULE_CONFIRMS);
    setCrmSyncedMap({ sceneC: false, sceneB: false, sceneA: false });
    setExpandedCrmCase(null);
    setCompletedActions({});
    setHighlightedTargetId(null);
    setActiveEvidence(null);
    setPolishErrors({});
    setYanPingDraft(composeYanCommercePingDraft());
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
    showToast('已重置回 12 月 22 日 17:48 初始状态');
  };

  /* ---------- 渲染单张分诊卡内部交付画布 ---------- */
  const renderEntryBody = (entry: UnifiedQueueEntry) => {
    if (entry.isFreeform && entry.freeformTask) {
      const ft = entry.freeformTask;
      const ftRules = evaluateDynamicRedlines(
        ft.draft,
        ft.dynamicRedlines,
        ft.requiresPriceSlot,
        ft.verifiedPriceWan,
      );

      return (
        <FocusedActionCanvas
          id={ft.id}
          recipientBadge={ft.recipientBadge}
          title={ft.title}
          deadline={ft.deadline}
          draft={ft.draft}
          onChangeDraft={(nextVal) =>
            setFreeformTasks((prev) =>
              prev.map((item) => (item.id === ft.id ? { ...item, draft: nextVal } : item)),
            )
          }
          onResetDraft={() =>
            setFreeformTasks((prev) =>
              prev.map((item) =>
                item.id === ft.id ? { ...item, draft: item.initialDraft } : item,
              ),
            )
          }
          guardrails={ftRules}
          landmines={ft.landmines}
          priceSlot={
            ft.requiresPriceSlot
              ? {
                  label: '内部核定费用',
                  value: ft.verifiedPriceWan,
                  placeholder: '待填',
                  quickFillLabel: '模拟同事回执填入 4.5 万',
                  quickFillValue: '4.5',
                  onChange: (val) =>
                    setFreeformTasks((prev) =>
                      prev.map((item) =>
                        item.id === ft.id
                          ? {
                              ...item,
                              draft: replacePriceTokenPreservingEdits(
                                item.draft,
                                item.verifiedPriceWan,
                                val,
                              ),
                              verifiedPriceWan: val,
                            }
                          : item,
                      ),
                    ),
                }
              : undefined
          }
          primaryActionLabel="复制成品并办结，推进下一急件"
          completed={ft.completed}
          onToggleComplete={async (copyText) => {
            if (ft.completed) {
              setFreeformTasks((prev) =>
                prev.map((item) => (item.id === ft.id ? { ...item, completed: false } : item)),
              );
              return;
            }
            await copyToClipboardSafe(copyText);
            setFreeformTasks((prev) =>
              prev.map((item) => (item.id === ft.id ? { ...item, completed: true } : item)),
            );
            showToast(`已办结「${ft.clientTitle}」事项`);
            advanceToNextPendingAfter(ft.id);
          }}
          onSelectEvidence={(ev) => {
            showToast(`触发红线原话：「${ev.quote}」`);
          }}
          onToast={showToast}
          hasApiKey={Boolean(llmConfig.apiKey.trim())}
          isPolishing={polishingId === ft.id}
          polishError={polishErrors[ft.id]}
          onPolishWithAi={(inst) =>
            runAiPolish({
              id: ft.id,
              recipientDesc: ft.clientTitle,
              hardRulesDesc: ft.dynamicRedlines.map((r) => r.title).join('；') || '保持专业得体',
              currentDraft: ft.draft,
              instruction: inst,
              verifiedPriceWan: ft.requiresPriceSlot ? ft.verifiedPriceWan : undefined,
              applyDraft: (next) =>
                setFreeformTasks((prev) =>
                  prev.map((item) => (item.id === ft.id ? { ...item, draft: next } : item)),
                ),
            })
          }
          onOpenByokModal={() => setByokOpen(true)}
        />
      );
    }

    switch (entry.builtinId) {
      case 'relay-yan':
        return (
          <FocusedActionCanvas
            id="relay-yan"
            recipientBadge="内部商务协同 · 闫姐"
            title="18:00 下班前一次性核清三单变更底价（解锁下游全部对外报价）"
            deadline="今日 18:00 前"
            draft={yanPingDraft}
            onChangeDraft={setYanPingDraft}
            onResetDraft={() => setYanPingDraft(composeYanCommercePingDraft())}
            guardrails={yanRules}
            primaryActionLabel="🔥 发给闫姐核价（即刻收到企微回执解锁 3 份报价）"
            completed={Boolean(completedActions['relay-yan'])}
            onToggleComplete={(txt) => void handleToggleCompleteBuiltin('relay-yan', txt)}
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
            recipientBadge="内部工程团队 · 魏巍（接续 15:29 微信提问）"
            title="答复湾屿理工多传感器同步实验场景 + 索取双固件 CSV 样表 & 预占 12/28 样机"
            deadline="今日下班前点火"
            draft={aWeiDraft}
            onChangeDraft={setAWeiDraft}
            onResetDraft={() =>
              setAWeiDraft(composeWeiEngineeringDraft(mutations.labExactDateConfirmed))
            }
            guardrails={aWeiRules}
            primaryActionLabel="🔥 回复阿巍微信（获取 CSV 样表并预占 12/28 样机）"
            completed={Boolean(completedActions['a-wei'])}
            onToggleComplete={(txt) => void handleToggleCompleteBuiltin('a-wei', txt)}
            onSelectEvidence={handleSelectEvidence}
            onToast={showToast}
            hasApiKey={Boolean(llmConfig.apiKey.trim())}
            onOpenByokModal={() => setByokOpen(true)}
          />
        );

      case 'c-internal':
        return (
          <FocusedActionCanvas
            id="c-internal"
            recipientBadge="内部工具研发组 & 工程排期"
            title="评估 S2 小机械爪靠近拦污栅“被子大缠绕物”边界 & 元旦后预排班"
            deadline="今日下班前挂号"
            draft={cInternalDraft}
            onChangeDraft={setCInternalDraft}
            onResetDraft={() =>
              setCInternalDraft(
                composeReservoirInternalDraft(cSplitClearing, mutations.reservoirDepthMeters),
              )
            }
            guardrails={effectiveCInternalRules}
            primaryActionLabel="🔥 提交研发评估挂号，推进下一急件"
            completed={Boolean(completedActions['c-internal'])}
            onToggleComplete={(txt) => void handleToggleCompleteBuiltin('c-internal', txt)}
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
            onChangeConfig={setBSampleConfig}
            guardrails={bSampleRules}
            coverNote={bCoverNote}
            completed={Boolean(completedActions['b-sample'])}
            onToggleComplete={(txt) => void handleToggleCompleteBuiltin('b-sample', txt)}
            onTriggerPrintPdf={() => {
              showToast('已拉起 A4 横向无裁切打印引擎（目标选“另存为 PDF”即可）');
              window.setTimeout(() => window.print(), 80);
            }}
            onSelectEvidence={handleSelectEvidence}
          />
        );

      case 'c-qiu':
        return (
          <FocusedActionCanvas
            id="c-qiu"
            recipientBadge="水库业主拍板人 · 邱主任（运行中心）"
            title="周三调阅局部资料与现场配合人员清单（3 条业主红线实时守护）"
            deadline="明日 12/23 周三下午前"
            draft={cQiuDraft}
            onChangeDraft={setCQiuDraft}
            onResetDraft={() => setCQiuDraft(composeQiuDraft(mutations.reservoirDepthMeters))}
            guardrails={cQiuRules}
            landmines={QIU_LANDMINE_PRESETS}
            primaryActionLabel="复制清单发邱主任，自动展开下一急件"
            completed={Boolean(completedActions['c-qiu'])}
            onToggleComplete={(txt) => void handleToggleCompleteBuiltin('c-qiu', txt)}
            onSelectEvidence={handleSelectEvidence}
            onToast={showToast}
            hasApiKey={Boolean(llmConfig.apiKey.trim())}
            isPolishing={polishingId === 'c-qiu'}
            polishError={polishErrors['c-qiu']}
            onPolishWithAi={(inst) =>
              runAiPolish({
                id: 'c-qiu',
                recipientDesc: '砚湖水库运行中心邱主任（体制内严谨业主）',
                hardRulesDesc:
                  '严禁附带公司/产品介绍、严禁出现任何金额报价、严禁要求外发资料室整套旧片；明确周四短会不去打扰',
                currentDraft: cQiuDraft,
                instruction: inst,
                applyDraft: setCQiuDraft,
              })
            }
            onOpenByokModal={() => setByokOpen(true)}
          />
        );

      case 'a-tang':
        return (
          <FocusedActionCanvas
            id="a-tang"
            recipientBadge="科研实验对接 · 唐沐博士（湾屿理工）"
            title="无烧字纯净流技术对比 + 25fps 逐帧时间戳 CSV & Python 脚本"
            deadline="周五午饭前技术生死线"
            draft={aTangDraft}
            onChangeDraft={setATangDraft}
            onResetDraft={() => setATangDraft(composeTangStudentDraft())}
            guardrails={aTangRules}
            showLabCsvArtifact
            primaryActionLabel="复制回复发唐沐，自动展开下一急件"
            completed={Boolean(completedActions['a-tang'])}
            onToggleComplete={(txt) => void handleToggleCompleteBuiltin('a-tang', txt)}
            onSelectEvidence={handleSelectEvidence}
            onToast={showToast}
            hasApiKey={Boolean(llmConfig.apiKey.trim())}
            isPolishing={polishingId === 'a-tang'}
            polishError={polishErrors['a-tang']}
            onPolishWithAi={(inst) =>
              runAiPolish({
                id: 'a-tang',
                recipientDesc: '湾屿理工唐沐博士生（Python多传感器同步实验）',
                hardRulesDesc: '注明网盘发无烧字未压缩原片、随附CSV样表验证采集端时间戳、预留12/28那周借测',
                currentDraft: aTangDraft,
                instruction: inst,
                applyDraft: setATangDraft,
              })
            }
            onOpenByokModal={() => setByokOpen(true)}
          />
        );

      case 'a-zhou':
        return (
          <FocusedActionCanvas
            id="a-zhou"
            recipientBadge="课题负责人 · 周岚老师（小海豹头像群）"
            title="1 套科研标准配置主报 + 二号机单列选配（避开 48 万单一来源审计红线）"
            deadline="本周内发课题组群"
            draft={aZhouDraft}
            onChangeDraft={setAZhouDraft}
            onResetDraft={() => setAZhouDraft(composeZhouGroupQuoteDraft(aSplitUnit, aUnitPriceWan))}
            guardrails={aZhouRules}
            landmines={SCENE_A_ZHOU_LANDMINES}
            strategyOptions={[
              {
                label: '推荐：拆单 1 套主报 + 二号机单列选配',
                active: aSplitUnit,
                onClick: () => {
                  setASplitUnit(true);
                  setAZhouDraft(composeZhouGroupQuoteDraft(true, aUnitPriceWan));
                },
              },
              {
                label: '试踩高危：按原卡开 48 万双机整单',
                active: !aSplitUnit,
                risky: true,
                onClick: () => {
                  setASplitUnit(false);
                  setAZhouDraft(composeZhouGroupQuoteDraft(false, aUnitPriceWan));
                },
              },
            ]}
            priceSlot={
              aSplitUnit
                ? {
                    label: '1套科研标配核定价',
                    value: aUnitPriceWan,
                    placeholder: '待核价',
                    quickFillLabel: '填入闫姐科研核定价 21.5 万',
                    quickFillValue: '21.5',
                    onChange: applyVerifiedLabUnitPrice,
                  }
                : undefined
            }
            primaryActionLabel="复制拆单方案发课题组群，推进下一急件"
            completed={Boolean(completedActions['a-zhou'])}
            onToggleComplete={(txt) => void handleToggleCompleteBuiltin('a-zhou', txt)}
            onSelectEvidence={handleSelectEvidence}
            onToast={showToast}
            hasApiKey={Boolean(llmConfig.apiKey.trim())}
            isPolishing={polishingId === 'a-zhou'}
            polishError={polishErrors['a-zhou']}
            onPolishWithAi={(inst) =>
              runAiPolish({
                id: 'a-zhou',
                recipientDesc: '湾屿理工周岚老师微信群',
                hardRulesDesc: '严禁开48万整单、二号机单列选配、严禁加密压缩包附件',
                currentDraft: aZhouDraft,
                instruction: inst,
                verifiedPriceWan: aUnitPriceWan,
                applyDraft: setAZhouDraft,
              })
            }
            onOpenByokModal={() => setByokOpen(true)}
          />
        );

      case 'b-he-quote':
        return (
          <FocusedActionCanvas
            id="b-he-quote"
            recipientBadge="渠道代理私聊 · 沅砺工程贺旭（严禁混入袁工样例）"
            title="望桐单桥巡查含差旅核定价 + 沅砺自购 S2 渠道报价单"
            deadline="核定单桥差旅后私发"
            draft={bHeQuoteDraft}
            onChangeDraft={setBHeQuoteDraft}
            onResetDraft={() =>
              setBHeQuoteDraft(
                composeBridgeHePrivateQuote(bSinglePriceWan, mutations.bridgeSonarConfirmed),
              )
            }
            guardrails={bHeQuoteRules}
            landmines={SCENE_B_HE_LANDMINES}
            priceSlot={{
              label: '望桐单桥含差旅价',
              value: bSinglePriceWan,
              placeholder: '待核价',
              quickFillLabel: '填入闫姐核定单趟价 3.8 万',
              quickFillValue: '3.8',
              onChange: applyVerifiedBridgePrice,
            }}
            primaryActionLabel="复制私信报价发贺旭，推进下一急件"
            completed={Boolean(completedActions['b-he-quote'])}
            onToggleComplete={(txt) => void handleToggleCompleteBuiltin('b-he-quote', txt)}
            onSelectEvidence={handleSelectEvidence}
            onToast={showToast}
            hasApiKey={Boolean(llmConfig.apiKey.trim())}
            isPolishing={polishingId === 'b-he-quote'}
            polishError={polishErrors['b-he-quote']}
            onPolishWithAi={(inst) =>
              runAiPolish({
                id: 'b-he-quote',
                recipientDesc: '渠道代理沅砺工程贺旭（私信内部报价）',
                hardRulesDesc: '抬头开沅砺工程，绝对禁止把设备报价混入给业主袁工的文件',
                currentDraft: bHeQuoteDraft,
                instruction: inst,
                verifiedPriceWan: bSinglePriceWan,
                applyDraft: setBHeQuoteDraft,
              })
            }
            onOpenByokModal={() => setByokOpen(true)}
          />
        );

      case 'c-he':
      default:
        return (
          <FocusedActionCanvas
            id="c-he"
            recipientBadge="渠道代理 · 沅砺工程贺旭（周五下午外出前）"
            title="砚湖水库一期坝检概算（清杂留空拒保）+ 核对维修框架清单"
            deadline="12/25 周五 12:00 前"
            draft={cHeDraft}
            onChangeDraft={setCHeDraft}
            onResetDraft={() =>
              setCHeDraft(
                composeHeReservoirDraft(
                  cSplitClearing,
                  cPriceWan,
                  bridgePdfFixed,
                  mutations.reservoirDepthMeters,
                ),
              )
            }
            guardrails={cHeRules}
            strategyOptions={[
              {
                label: '推荐：仅报一期坝检 + 清杂留空拒保',
                active: cSplitClearing,
                onClick: () => {
                  setCSplitClearing(true);
                  setCHeDraft(
                    composeHeReservoirDraft(
                      true,
                      cPriceWan,
                      bridgePdfFixed,
                      mutations.reservoirDepthMeters,
                    ),
                  );
                },
              },
              {
                label: '试踩高危：坝检+清杂合并打包试抓',
                active: !cSplitClearing,
                risky: true,
                onClick: () => {
                  setCSplitClearing(false);
                  setCHeDraft(
                    composeHeReservoirDraft(
                      false,
                      cPriceWan,
                      bridgePdfFixed,
                      mutations.reservoirDepthMeters,
                    ),
                  );
                },
              },
            ]}
            priceSlot={{
              label: '一期坝检核定价',
              value: cPriceWan,
              placeholder: '待核价',
              quickFillLabel: '填入闫姐核定单检价 4.8 万',
              quickFillValue: '4.8',
              onChange: applyVerifiedReservoirPrice,
            }}
            primaryActionLabel="复制概算回执发贺旭，完成闭环"
            completed={Boolean(completedActions['c-he'])}
            onToggleComplete={(txt) => void handleToggleCompleteBuiltin('c-he', txt)}
            onSelectEvidence={handleSelectEvidence}
            onToast={showToast}
            hasApiKey={Boolean(llmConfig.apiKey.trim())}
            isPolishing={polishingId === 'c-he'}
            polishError={polishErrors['c-he']}
            onPolishWithAi={(inst) =>
              runAiPolish({
                id: 'c-he',
                recipientDesc: '渠道代理沅砺工程贺旭',
                hardRulesDesc: '清杂项必须留空拒保，严禁写保证清干净，核对维修框架清单',
                currentDraft: cHeDraft,
                instruction: inst,
                verifiedPriceWan: cPriceWan,
                applyDraft: setCHeDraft,
              })
            }
            onOpenByokModal={() => setByokOpen(true)}
          />
        );
    }
  };

  /* ---------- 右侧伴随画布（桌面常驻 / 手机单实例 Bottom Sheet） ---------- */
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

  const sheetVisible = (!isDesktopLg || stage === 'chaos_intro') && mobileSheetOpen;

  useEffect(() => {
    if (!sheetVisible) {
      if (wasSheetOpenRef.current) {
        wasSheetOpenRef.current = false;
        sheetPrevFocusRef.current?.focus?.();
      }
      return;
    }
    if (!wasSheetOpenRef.current) {
      wasSheetOpenRef.current = true;
      sheetPrevFocusRef.current = document.activeElement as HTMLElement | null;
      window.requestAnimationFrame(() => sheetCloseBtnRef.current?.focus());
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileSheetOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [sheetVisible]);

  const renderCompanionPane = (inDraggableSheet = false) => (
    <LayoutGroup id={inDraggableSheet ? 'sheet-companion-group' : 'desk-companion-group'}>
      <div className="flex h-full flex-col bg-white">
      <div
        onPointerDown={inDraggableSheet ? (e) => sheetDragControls.start(e) : undefined}
        style={inDraggableSheet ? { touchAction: 'none' } : undefined}
        className="flex shrink-0 items-center justify-between gap-2 border-b border-zinc-200/80 px-4 py-2.5"
      >
        <div
          role="tablist"
          aria-label="伴随工作台切换"
          onPointerDown={(e) => e.stopPropagation()}
          className="inline-flex rounded-xl bg-zinc-100 p-1"
        >
          <SlidingTabButton
            role="tab"
            ariaSelected={companionTab === 'calendar'}
            active={companionTab === 'calendar'}
            onClick={() => setCompanionTab('calendar')}
            layoutGroupId={inDraggableSheet ? 'sheet-companion-pill' : 'desk-companion-pill'}
            variant="white"
            className="!px-3 !py-1.5"
          >
            <Calendar className="h-3.5 w-3.5" />
            双泳道排班周历
          </SlidingTabButton>
          <SlidingTabButton
            role="tab"
            ariaSelected={companionTab === 'dossier'}
            active={companionTab === 'dossier'}
            onClick={() => setCompanionTab('dossier')}
            layoutGroupId={inDraggableSheet ? 'sheet-companion-pill' : 'desk-companion-pill'}
            variant="white"
            className="!px-3 !py-1.5"
          >
            <Mic className="h-3.5 w-3.5" />
            录音与四源原材
          </SlidingTabButton>
        </div>

        <button
          ref={inDraggableSheet ? sheetCloseBtnRef : undefined}
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => setMobileSheetOpen(false)}
          aria-label="关闭抽屉"
          className={`tactile-btn inline-flex h-8 w-8 items-center justify-center rounded-xl bg-zinc-100 text-zinc-600 hover:bg-zinc-200 ${
            stage === 'chaos_intro' ? '' : 'lg:hidden'
          }`}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="scroll-pane flex-1 overflow-y-auto p-4 pb-20">
        <motion.div
          key={companionTab}
          initial={{ opacity: 0.35, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
        >
          {companionTab === 'calendar' ? (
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
                setMobileSheetOpen(false);
                focusAndScrollToCard(aid);
              }}
              onSelectEvidence={handleSelectEvidence}
            />
          ) : (
            <RawDossierDrawer
              activeCaseId={dossierCaseId}
              onSelectCaseId={setDossierCaseId}
              activeSource={dossierSource}
              onSelectSource={setDossierSource}
              highlightedTargetId={highlightedTargetId}
              jumpSeq={evidenceJumpSeq}
              onHighlightTarget={setHighlightedTargetId}
              activeEvidence={activeEvidence}
              showResolvedAsr={showResolvedAsr}
              onToggleResolvedAsr={() => setShowResolvedAsr((v) => !v)}
            />
          )}
        </motion.div>
      </div>
      </div>
    </LayoutGroup>
  );

  const hasApiKey = Boolean(llmConfig.apiKey.trim());
  const totalCount = unifiedQueue.length;
  const doneCount = doneEntries.length;

  return (
    <MotionConfig reducedMotion="user">
      {/* 真实 A4 横向 PDF 打印专用 DOM */}
      <PrintOnlyBridgeSheet config={bSampleConfig} />

      <div
        id="app-screen-shell"
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes('Files')) {
            e.preventDefault();
            if (!dropModalOpen) setDropModalOpen(true);
          }
        }}
        onDrop={(e) => {
          if (e.dataTransfer.files?.length) {
            e.preventDefault();
            setPendingDroppedFile(e.dataTransfer.files[0] ?? null);
            setDropModalOpen(true);
          }
        }}
        className="flex h-dvh flex-col overflow-hidden bg-[#f6f6f7] text-zinc-900"
      >
        {/* 纯净零黑话顶栏：GPU 合成层 + 按压微阻尼 */}
        <header className="z-30 flex h-14 shrink-0 transform-gpu items-center justify-between gap-2 border-b border-zinc-200/80 bg-white/92 px-3.5 backdrop-blur-sm sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-zinc-950 text-xs font-bold text-white shadow-sm">
              汐
            </span>
            <div className="flex min-w-0 items-center gap-2">
              <h1 className="truncate text-sm font-semibold tracking-tight text-zinc-950">
                小汐
              </h1>
              <span className="hidden text-xs text-zinc-400 sm:inline">
                {SCENE_META.salesOwner} · 12月22日 17:48 车内工作流
              </span>
              {stage === 'triage_desk' && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileSheetOpen(false);
                    setStage('chaos_intro');
                  }}
                  className="tactile-btn ml-1 hidden items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 md:inline-flex"
                >
                  <ArrowLeft className="h-3 w-3" />
                  三摊原材对比
                </button>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setDropModalOpen(true)}
              className="tactile-btn inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-zinc-950 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-zinc-800"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>丢语音 / 文件 / 微信</span>
            </button>

            {(stage === 'chaos_intro' || !isDesktopLg) && (
              <button
                type="button"
                onClick={() => setMobileSheetOpen(true)}
                className="tactile-btn inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50"
              >
                <Calendar className="h-3.5 w-3.5 text-zinc-500" />
                <span className="hidden sm:inline">周历 / 原材</span>
                <span className="sm:hidden">原材</span>
              </button>
            )}

            {stage === 'triage_desk' && (
              <button
                type="button"
                onClick={handleResetAll}
                title="重置全部进度"
                className="tactile-btn inline-flex min-h-[34px] items-center rounded-xl border border-zinc-200 bg-white p-2 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </header>

        {/* 舞台切换：Before（三摊混乱原材） -> After（极致留白全景分诊台）丝滑衔接 */}
        <AnimatePresence
          mode="wait"
          initial={false}
          onExitComplete={() => {
            if (pendingScrollCardRef.current) {
              const targetId = pendingScrollCardRef.current;
              pendingScrollCardRef.current = null;
              scrollCardIntoComfortableView(targetId, 60);
            }
          }}
        >
          {stage === 'chaos_intro' ? (
            <motion.div
              key="stage-chaos"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, y: -8 }}
              transition={EASE_STAGE}
              className="scroll-pane flex-1 overflow-y-auto"
            >
              <ChaosToOrderStage
                onCompleteTransform={() => {
                  setMobileSheetOpen(false);
                  setStage('triage_desk');
                }}
                onSkipInstant={() => {
                  setMobileSheetOpen(false);
                  setStage('triage_desk');
                }}
                onOpenMultimodalDrop={() => setDropModalOpen(true)}
                onInspectRawCase={handleInspectRawFromIntro}
              />
            </motion.div>
          ) : (
            <motion.div
              key="stage-desk"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={EASE_STAGE}
              className="flex min-h-0 flex-1"
            >
              <main className="scroll-pane flex-1 overflow-y-auto px-3.5 py-6 sm:px-8">
                <LayoutGroup id="triage-queue-layout">
                  <div className="mx-auto max-w-[740px] space-y-6 pb-24">
                    {/* 极简今日战局头卡（带环形进度与翻滚数字） */}
                    <motion.section
                      layout="position"
                      transition={SPRING_LAYOUT}
                      className="surface-card rounded-2xl p-4 sm:p-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2.5">
                            <TactileProgressRing done={doneCount} total={totalCount} />
                            <h2 className="text-base font-semibold tracking-tight text-zinc-950">
                              {pendingEntries.length === 0 ? (
                                '🎉 今晚待办已全部清零'
                              ) : (
                                <>
                                  今晚待拍板{' '}
                                  <RollingCounter
                                    value={pendingEntries.length}
                                    className="mx-0.5 font-mono"
                                  />{' '}
                                  项
                                </>
                              )}
                            </h2>
                            <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 font-mono text-[11px] font-medium text-zinc-600">
                              已完成 <RollingCounter value={doneCount} />/{totalCount}
                            </span>
                          </div>
                          <p className="mt-1.5 text-xs leading-relaxed text-zinc-500">
                            {pendingEntries.length === 0
                              ? '3 场拜访的内部核价、催办横版 PDF 与甲方高红线事项均已妥当处理。'
                              : '小汐已按「先抓 18:00 下班前同事点火 → 秒清催办 PDF → 定神核发甲方红线件」排好最优顺序，点任意行亦可随时插队。'}
                          </p>
                        </div>

                        <AnimatePresence initial={false}>
                          {fireFirstPending.length > 0 && (
                            <motion.div
                              key="batch-fire-wrap"
                              initial={{ opacity: 0, scale: 0.95 }}
                              animate={{ opacity: 1, scale: 1 }}
                              exit={{ opacity: 0, scale: 0.95 }}
                              transition={SPRING_MODAL}
                            >
                              <button
                                type="button"
                                onClick={() => void handleBatchFireAllInternal()}
                                className="tactile-btn inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-zinc-950 shadow-sm hover:bg-amber-400 hover:shadow-md"
                              >
                                <Flame className="h-3.5 w-3.5 fill-current" />
                                一键发出 <RollingCounter value={fireFirstPending.length} />{' '}
                                条同事点火（10秒拿回核价与样表）
                              </button>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>

                      {/* 仿企业微信即时同事回执气泡（级联弹簧飞入） */}
                      <SmoothExpand show={yanReplied || weiReplied || rdReplied}>
                        <div className="mt-4 space-y-2 border-t border-zinc-100 pt-3.5">
                          <AnimatePresence initial={false}>
                            {yanReplied && (
                              <motion.div
                                key="reply-yan"
                                initial={{ opacity: 0, y: 8, scale: 0.985 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: -4 }}
                                transition={SPRING_LAYOUT}
                                className="flex items-start gap-2.5 rounded-xl border border-emerald-200/85 bg-emerald-50/55 p-3 text-xs"
                              >
                                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-700 text-[11px] font-bold text-white shadow-sm">
                                  闫
                                </span>
                                <div className="min-w-0 flex-1 space-y-1.5">
                                  <div className="flex items-center justify-between">
                                    <span className="font-semibold text-zinc-950">
                                      商务 · 闫姐{' '}
                                      <span className="font-normal text-zinc-400">
                                        17:54 企微回执
                                      </span>
                                    </span>
                                    <span className="text-[11px] font-medium text-emerald-700">
                                      ✓ 已自动解锁 3 张报价卡
                                    </span>
                                  </div>
                                  <p className="text-zinc-700">
                                    “三单变更底价核好了，清杂千万别打包报，直接按下面核定数发：”
                                  </p>
                                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                                    <button
                                      type="button"
                                      onClick={() => focusAndScrollToCard('b-he-quote')}
                                      className="tactile-btn inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-950 shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:bg-emerald-100/60"
                                    >
                                      望桐单桥含差旅 3.8 万 → 去发贺旭 ↗
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => focusAndScrollToCard('c-he')}
                                      className="tactile-btn inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-950 shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:bg-emerald-100/60"
                                    >
                                      砚湖单次坝检 4.8 万 → 去发周五概算 ↗
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => focusAndScrollToCard('a-zhou')}
                                      className="tactile-btn inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-950 shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:bg-emerald-100/60"
                                    >
                                      湾屿单套科研包 21.5 万 → 去发课题组群 ↗
                                    </button>
                                  </div>
                                </div>
                              </motion.div>
                            )}

                            {weiReplied && (
                              <motion.div
                                key="reply-wei"
                                initial={{ opacity: 0, y: 8, scale: 0.985 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: -4 }}
                                transition={SPRING_LAYOUT}
                                className="flex items-start gap-2.5 rounded-xl border border-zinc-200/90 bg-zinc-50/85 p-3 text-xs"
                              >
                                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-zinc-800 text-[11px] font-bold text-white shadow-sm">
                                  巍
                                </span>
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="font-semibold text-zinc-950">
                                      工程组 · 魏巍{' '}
                                      <span className="font-normal text-zinc-400">
                                        17:56 企微回执
                                      </span>
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => focusAndScrollToCard('a-tang')}
                                      className="tactile-btn text-[11px] font-semibold text-zinc-900 underline"
                                    >
                                      查看唐沐样数据交付卡 ↗
                                    </button>
                                  </div>
                                  <p className="mt-0.5 text-zinc-600">
                                    “明白实验场景了！展会机新版固件确认支持硬件曝光微秒时间戳，25fps 无烧字样片和 6 帧 CSV 已挂进附件，12/28 那周样机已替你锁档。”
                                  </p>
                                </div>
                              </motion.div>
                            )}

                            {rdReplied && (
                              <motion.div
                                key="reply-rd"
                                initial={{ opacity: 0, y: 8 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -4 }}
                                transition={SPRING_LAYOUT}
                                className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200/80 bg-zinc-50/60 px-3 py-2 text-xs text-zinc-600"
                              >
                                <span>
                                  <strong className="text-zinc-900">工具研发组回执：</strong>S2 小夹爪严禁触碰水库拦污栅旧绳缠绕物（防脐带缆挂死），一期保持清杂留空、仅做抵近观察。
                                </span>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      </SmoothExpand>

                      {/* 最近一次语音/文件/新随记分诊回执 */}
                      <SmoothExpand show={Boolean(recentReceipt)}>
                        {recentReceipt && (
                          <div className="mt-3.5 rounded-xl border border-emerald-200 bg-emerald-50/45 p-3 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-zinc-950">
                                ✓ {recentReceipt.title}
                              </span>
                              <button
                                type="button"
                                onClick={() => setRecentReceipt(null)}
                                className="text-[11px] text-zinc-400 hover:text-zinc-800"
                              >
                                收起
                              </button>
                            </div>
                            <ul className="mt-1.5 space-y-1 text-[11.5px] text-zinc-700">
                              {recentReceipt.steps.map((s, idx) => (
                                <li key={idx} className="flex items-start gap-1.5">
                                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                                  <span>{s}</span>
                                </li>
                              ))}
                            </ul>
                            {recentReceipt.showCalendarJump && (
                              <button
                                type="button"
                                onClick={() => {
                                  setCompanionTab('calendar');
                                  setMobileSheetOpen(true);
                                }}
                                className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-zinc-950 underline lg:hidden"
                              >
                                查看已更新排班周历 →
                              </button>
                            )}
                          </div>
                        )}
                      </SmoothExpand>
                    </motion.section>

                    {/* 扁平同级四顺位与已办妥队列：所有卡片在同一父容器下作为直接兄弟节点渲染，跨顺位解锁与办结归档全程保持单实例真实 FLIP 弹簧滑行，零重复 ID 与零滑块碰撞 */}
                    <div id="triage-queue-list" aria-label="智能分诊队列" className="space-y-2.5">
                      {groupedPendingTiers.flatMap((group, gIdx) => [
                        <motion.div
                          layout="position"
                          transition={SPRING_LAYOUT}
                          key={`hdr-${group.tier}`}
                          className={`px-1 ${gIdx > 0 ? 'pt-3' : ''}`}
                        >
                          <h3 className="text-xs font-semibold tracking-tight text-zinc-900">
                            {group.meta.heading}
                          </h3>
                          <p className="text-[11.5px] text-zinc-400">{group.meta.sub}</p>
                        </motion.div>,
                        ...group.items.map((entry) => (
                          <TriageInlineCard
                            key={entry.id}
                            id={entry.id}
                            tier={entry.tier}
                            isCustomFreeform={entry.isFreeform}
                            freeformEngine={entry.freeformTask?.engineUsed}
                            projectTag={entry.projectTag}
                            title={entry.title}
                            deadline={entry.deadline}
                            whyRankedHere={entry.whyRankedHere}
                            personaBrief={entry.personaBrief}
                            redlineCount={entry.redlineCount}
                            justUnlocked={Boolean(justUnlockedIds[entry.id])}
                            status={entry.status}
                            expanded={expandedId === entry.id}
                            onToggleExpand={() =>
                              setExpandedId((prev) => (prev === entry.id ? null : entry.id))
                            }
                            keyEvidence={entry.keyEvidence}
                            onSelectEvidence={handleSelectEvidence}
                            waitingColleagueHint={entry.waitingColleagueHint}
                            onQuickFireColleague={
                              entry.status === 'waiting_colleague'
                                ? handleQuickFireYanOnly
                                : undefined
                            }
                            xrayEnabled={architectureXray}
                            xrayInfo={entry.xrayInfo}
                          >
                            {renderEntryBody(entry)}
                          </TriageInlineCard>
                        )),
                      ])}

                      {doneEntries.length > 0 && (
                        <motion.div
                          layout="position"
                          transition={SPRING_LAYOUT}
                          key="hdr-done"
                          className="px-1 pt-3 text-xs font-semibold text-zinc-400"
                        >
                          ✓ 今日已办妥（<RollingCounter value={doneEntries.length} /> 项 · 点击可复查或撤回）
                        </motion.div>
                      )}

                      {doneEntries.map((entry) => (
                        <TriageInlineCard
                          key={entry.id}
                          id={entry.id}
                          tier={entry.tier}
                          isCustomFreeform={entry.isFreeform}
                          freeformEngine={entry.freeformTask?.engineUsed}
                          projectTag={entry.projectTag}
                          title={entry.title}
                          deadline={entry.deadline}
                          whyRankedHere={entry.whyRankedHere}
                          personaBrief={entry.personaBrief}
                          redlineCount={entry.redlineCount}
                          status="done"
                          expanded={expandedId === entry.id}
                          onToggleExpand={() =>
                            setExpandedId((prev) => (prev === entry.id ? null : entry.id))
                          }
                          keyEvidence={entry.keyEvidence}
                          onSelectEvidence={handleSelectEvidence}
                          xrayEnabled={architectureXray}
                          xrayInfo={entry.xrayInfo}
                        >
                          {renderEntryBody(entry)}
                        </TriageInlineCard>
                      ))}
                    </div>

                    {/* 底部清爽收尾：自动挡掉的 2 场空跑行程 & 三案 CRM 泡沫纠偏写回 */}
                    <motion.section
                      layout="position"
                      transition={SPRING_LAYOUT}
                      className="surface-card space-y-3 rounded-2xl p-4 sm:p-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-xs font-semibold text-zinc-900">
                          已自动替你省下的 2 场白跑外勤 & 三案 CRM 旧卡纠偏
                        </h3>
                        <span className="text-[11px] text-zinc-400">点原话脚标核对依据</span>
                      </div>

                      <div className="grid gap-2 sm:grid-cols-2">
                        <div className="rounded-xl bg-zinc-50/85 p-3 text-xs transition-colors hover:bg-zinc-100/70">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-emerald-800">
                              ✓ 免跑省半天 · 12/24 周四上午
                            </span>
                            <button
                              type="button"
                              onClick={() => handleSelectEvidence(EVIDENCE_INDEX.wxQiu2)}
                              className="rounded-md px-1.5 py-0.5 font-mono text-[10.5px] text-zinc-500 hover:bg-white hover:text-zinc-950"
                            >
                              微信 17:10 ↗
                            </button>
                          </div>
                          <p className="mt-1 font-medium text-zinc-900">
                            砚湖水库交接班短会无需前往
                          </p>
                        </div>

                        <div className="rounded-xl bg-zinc-50/85 p-3 text-xs transition-colors hover:bg-zinc-100/70">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-emerald-800">
                              ✓ 已拦盲目进场 · 北洄河望桐桥
                            </span>
                            <button
                              type="button"
                              onClick={() => handleSelectEvidence(SCENE_B_EVIDENCE.tr2_0038)}
                              className="rounded-md px-1.5 py-0.5 font-mono text-[10.5px] text-zinc-500 hover:bg-white hover:text-zinc-950"
                            >
                              录音 00:38 ↗
                            </button>
                          </div>
                          <p className="mt-1 font-medium text-zinc-900">
                            叫停未批先进场，先交 1 页白牌样例
                          </p>
                        </div>
                      </div>

                      <div className="divide-y divide-zinc-100 rounded-xl border border-zinc-200/75">
                        {CASE_ORDER.map((cid) => {
                          const bundle = CASE_BUNDLES[cid];
                          const diffs =
                            cid === 'sceneC'
                              ? cCrmDiffs
                              : cid === 'sceneB'
                                ? bCrmDiffs
                                : aCrmDiffs;
                          const synced = crmSyncedMap[cid];
                          const isOpen = expandedCrmCase === cid;

                          return (
                            <div key={cid} className="px-3.5 py-2.5 text-xs">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <button
                                  type="button"
                                  aria-expanded={isOpen}
                                  onClick={() => setExpandedCrmCase(isOpen ? null : cid)}
                                  className="no-tactile -ml-1.5 inline-flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-left font-medium text-zinc-800 transition-colors hover:bg-zinc-100 hover:text-zinc-950 active:bg-zinc-200/60"
                                >
                                  <span>{bundle.avatarEmoji}</span>
                                  <span className="font-semibold">{bundle.shortTitle}</span>
                                  <span className="font-mono text-[11px] text-zinc-400">
                                    {bundle.projectCode}
                                  </span>
                                  <span className="text-[11px] text-zinc-400">
                                    · 纠偏 {diffs.length} 项
                                  </span>
                                  <ChevronDown
                                    className={`h-3.5 w-3.5 text-zinc-400 transition-transform duration-200 ease-out ${
                                      isOpen ? 'rotate-180 text-zinc-700' : 'rotate-0'
                                    }`}
                                  />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    const next = !synced;
                                    setCrmSyncedMap((p) => ({ ...p, [cid]: next }));
                                    showToast(
                                      next
                                        ? `已将 ${bundle.projectCode} 纠偏实况写回 CRM`
                                        : '已撤回项目卡更新',
                                    );
                                  }}
                                  className={`tactile-btn inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                                    synced
                                      ? 'bg-emerald-100 text-emerald-900'
                                      : 'bg-zinc-900 text-white shadow-sm hover:bg-zinc-800'
                                  }`}
                                >
                                  <SpringMorphContent stateKey={synced ? 'synced' : 'idle'}>
                                    {synced && <Check className="h-3 w-3 stroke-[2.5]" />}
                                    {synced ? '已写回 CRM' : '更新项目卡'}
                                  </SpringMorphContent>
                                </button>
                              </div>

                              <SmoothExpand show={isOpen}>
                                <div className="mt-2 space-y-2 border-t border-zinc-100 pt-2">
                                  {diffs.map((d) => (
                                    <div key={d.field} className="rounded-lg bg-zinc-50 p-2">
                                      <div className="flex items-center justify-between">
                                        <span className="font-semibold text-zinc-800">
                                          {d.field}
                                        </span>
                                        {d.evidence && (
                                          <button
                                            type="button"
                                            onClick={() => handleSelectEvidence(d.evidence!)}
                                            className="inline-flex items-center gap-0.5 font-mono text-[10.5px] text-zinc-500 hover:text-zinc-950"
                                          >
                                            {d.evidence.label}
                                            <ArrowUpRight className="h-2.5 w-2.5" />
                                          </button>
                                        )}
                                      </div>
                                      <p className="mt-0.5 text-[11px] text-zinc-400 line-through">
                                        旧卡：{d.before}
                                      </p>
                                      <p className="mt-0.5 text-[11.5px] text-zinc-900">
                                        真相：{d.after}
                                      </p>
                                    </div>
                                  ))}
                                </div>
                              </SmoothExpand>
                            </div>
                          );
                        })}
                      </div>
                    </motion.section>
                  </div>
                </LayoutGroup>
              </main>

              {/* 桌面端常驻右侧双泳道周历与录音原材 */}
              {isDesktopLg && (
                <aside
                  aria-label="排班周历与四源原材档案"
                  className="h-[calc(100dvh-3.5rem)] w-[440px] shrink-0 border-l border-zinc-200/75 bg-white xl:w-[490px]"
                >
                  {renderCompanionPane(false)}
                </aside>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* 移动端（或开场舞台看原件时）支持手指竖向 1:1 遮罩浓度跟随收起的 iOS 级半屏 Sheet */}
        <AnimatePresence onExitComplete={() => sheetY.set(sheetDismissPx)}>
          {(!isDesktopLg || stage === 'chaos_intro') && mobileSheetOpen && (
            <motion.div
              key="mobile-sheet-root"
              onClick={() => setMobileSheetOpen(false)}
              className="fixed inset-0 z-50 flex items-end justify-center"
            >
              <motion.div
                aria-hidden="true"
                style={{ opacity: sheetBackdropOpacity }}
                className="pointer-events-none absolute inset-0 bg-black/40 backdrop-blur-[1.5px]"
              />
              <motion.div
                key="mobile-sheet-panel"
                style={{ y: sheetY }}
                initial={{ y: sheetDismissPx }}
                animate={{ y: 0 }}
                exit={{ y: sheetDismissPx }}
                transition={SPRING_SHEET}
                drag="y"
                dragControls={sheetDragControls}
                dragListener={false}
                dragConstraints={{ top: 0 }}
                dragElastic={{ top: 0.04, bottom: 0 }}
                dragSnapToOrigin
                onDragEnd={(_, info) => {
                  if (info.offset.y > 95 || info.velocity.y > 420) {
                    setMobileSheetOpen(false);
                  }
                }}
                role="dialog"
                aria-modal="true"
                aria-label="排班周历与录音原材抽屉"
                onClick={(e) => e.stopPropagation()}
                className="relative z-10 flex h-[85dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl"
              >
                <div
                  onPointerDown={(e) => sheetDragControls.start(e)}
                  style={{ touchAction: 'none' }}
                  className="flex cursor-grab justify-center pt-2.5 pb-1 active:cursor-grabbing"
                >
                  <span className="h-1.5 w-11 rounded-full bg-zinc-300 transition-colors hover:bg-zinc-400" />
                </div>
                <div className="min-h-0 flex-1">{renderCompanionPane(true)}</div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 独立剥离的面试评审官悬浮控制台 */}
        <ReviewerFloatingPod
          hasApiKey={hasApiKey}
          modelName={llmConfig.model}
          xrayEnabled={architectureXray}
          onToggleXray={() => {
            setArchitectureXray((v) => !v);
            if (stage === 'chaos_intro') {
              setMobileSheetOpen(false);
              setStage('triage_desk');
            }
          }}
          onOpenByok={() => setByokOpen(true)}
          onWipeApiKey={() => {
            setLlmConfig((prev) => ({ ...prev, apiKey: '' }));
            showToast('已从当前浏览器内存彻底销毁 API Key');
          }}
          onOpenDesign={() => setDesignOpen(true)}
          onReplayIntro={() => {
            setMobileSheetOpen(false);
            setStage('chaos_intro');
          }}
        />

        {/* 物理弹簧进退场 Toast（外层静态居中防 Framer Motion 内联 transform 覆盖 -translate-x-1/2） */}
        <div className="pointer-events-none fixed inset-x-0 bottom-16 z-50 flex justify-center px-4 print:hidden">
          <AnimatePresence>
            {toastMsg && (
              <motion.div
                key={toastMsg}
                initial={{ opacity: 0, y: 14, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.97 }}
                transition={SPRING_MODAL}
                role="status"
                aria-live="polite"
                className="flex w-max max-w-full items-center gap-2 rounded-2xl bg-zinc-950/95 px-4 py-2.5 text-xs font-medium text-white shadow-xl backdrop-blur"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>{toastMsg}</span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <MultimodalDropModal
          open={dropModalOpen}
          onClose={() => setDropModalOpen(false)}
          hasApiKey={hasApiKey}
          modelName={llmConfig.model}
          isProcessing={isParsingChaos}
          initialDroppedFile={pendingDroppedFile}
          onClearInitialFile={() => setPendingDroppedFile(null)}
          onSubmitText={handleDropChaosSubmit}
          onJumpToBuiltinCase={(cid) => {
            const firstCardByCase: Record<ProjectCaseId, ActionItemId> = {
              sceneC: 'c-qiu',
              sceneB: 'b-sample',
              sceneA: 'a-tang',
            };
            focusAndScrollToCard(firstCardByCase[cid]);
            showToast(`已定位至 ${CASE_BUNDLES[cid].shortTitle} 核心交付卡`);
          }}
        />

        <DesignDrawer open={designOpen} onClose={() => setDesignOpen(false)} />
        <ByokModal
          open={byokOpen}
          onClose={() => setByokOpen(false)}
          config={llmConfig}
          onSaveConfig={(cfg) => {
            setLlmConfig(cfg);
            showToast(
              cfg.apiKey
                ? `已启用自备 ${cfg.model} 满血直连（仅存当前页内存）`
                : '已切换回本地零延迟动态编译引擎',
            );
          }}
        />
      </div>
    </MotionConfig>
  );
}
