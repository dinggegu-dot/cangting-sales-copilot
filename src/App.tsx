import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  Flame,
  KeyRound,
  Loader2,
  Mic,
  Plus,
  Radio,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { callOpenAiCompatibleChat, type LlmConfig } from './ai/llmClient';
import { buildDraftPolishPrompt } from './ai/prompts';
import { BridgeSampleWidget } from './components/BridgeSampleWidget';
import { ByokModal } from './components/ByokModal';
import { DesignDrawer } from './components/DesignDrawer';
import { DualLaneCalendarCanvas } from './components/DualLaneCalendarCanvas';
import { FocusedActionCanvas } from './components/FocusedActionCanvas';
import { PrintOnlyBridgeSheet } from './components/PrintOnlyBridgeSheet';
import { RawDossierDrawer } from './components/RawDossierDrawer';
import {
  TriageInlineCard,
  type ArchitectureXrayInfo,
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
  FREEFORM_TEST_PRESETS,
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
  BREAKING_SIGNAL_PRESETS,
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

export default function App() {
  // 焦点展开卡片 ID（默认展开第 1 顺位内部点火首卡：赶 18:00 前找商务闫姐核价）
  const [expandedId, setExpandedId] = useState<string | null>('relay-yan');
  const [architectureXray, setArchitectureXray] = useState(false);

  // 顶部「随手丢入新现场碎片 / 自由实测舱」状态
  const [dropzoneOpen, setDropzoneOpen] = useState(false);
  const [chaosInput, setChaosInput] = useState('');
  const [isParsingChaos, setIsParsingChaos] = useState(false);
  const [presetMode, setPresetMode] = useState<'freeform' | 'breaking'>('freeform');
  const [freeformTasks, setFreeformTasks] = useState<FreeformTriageTask[]>([]);
  const [recentReceipt, setRecentReceipt] = useState<LiveFeedReceipt | null>(null);

  // 动态上下文变更（突发水深/声呐/排班/自定义日程）
  const [mutations, setMutations] = useState<LiveContextMutations>(INITIAL_LIVE_MUTATIONS);

  // 右侧伴随画布（桌面双泳道周历 & 录音四源原材 / 手机半屏 Sheet）
  const [companionTab, setCompanionTab] = useState<CompanionTab>('calendar');
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  // 排班确认、CRM 同步与事项办结状态
  const [confirmedSchedules, setConfirmedSchedules] =
    useState<Record<string, boolean>>(INITIAL_SCHEDULE_CONFIRMS);
  const [crmSyncedMap, setCrmSyncedMap] = useState<Record<ProjectCaseId, boolean>>({
    sceneC: false,
    sceneB: false,
    sceneA: false,
  });
  const [expandedCrmCase, setExpandedCrmCase] = useState<ProjectCaseId | null>(null);
  const [completedActions, setCompletedActions] = useState<Record<string, boolean>>({});
  const [colleagueRelayReceipts, setColleagueRelayReceipts] = useState<string[]>([]);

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

  /* ---------- 对内同事点火回执闭环（闫姐核价解锁 3 单 / 阿巍回 CSV 样表锁样机） ---------- */
  const triggerYanRelayUnlock = () => {
    if (!isValidPositivePrice(bSinglePriceWan)) applyVerifiedBridgePrice('3.8');
    if (!isValidPositivePrice(cPriceWan)) applyVerifiedReservoirPrice('4.8');
    if (!isValidPositivePrice(aUnitPriceWan)) applyVerifiedLabUnitPrice('21.5');
    setColleagueRelayReceipts((prev) => {
      const msg =
        '商务闫姐 17:54 回执：望桐单桥含外地差旅核定 3.8 万 ｜ 砚湖一期单次坝检核定 4.8 万（清杂留空不报）｜ 湾屿理工单套科研包核定 21.5 万 → 已自动回填解锁 3 份对外报价卡！';
      return prev.includes(msg) ? prev : [msg, ...prev];
    });
  };

  const triggerWeiRelayUnlock = () => {
    setConfirmedSchedules((p) => ({ ...p, 'sch-a-loaner-1228': true }));
    setColleagueRelayReceipts((prev) => {
      const msg =
        '工程魏巍 17:56 回执：展会机新版固件已确认输出硬件曝光微秒时间戳（device_capture_pts_us），25fps 无烧字样片与 6 帧 CSV 已就绪，12/28 那周借测样机已预占！';
      return prev.includes(msg) ? prev : [msg, ...prev];
    });
  };

  const triggerRdRelayUnlock = () => {
    setConfirmedSchedules((p) => ({ ...p, 'sch-c-post-newyear': true }));
    setColleagueRelayReceipts((prev) => {
      const msg =
        '工具研发组回执：S2 小机械爪严禁直接触碰水库拦污栅旧绳缠绕物（防脐带缆挂死），一期请保持清杂留空、仅做安全视距抵近观察。';
      return prev.includes(msg) ? prev : [msg, ...prev];
    });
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
        projectTag: '新丢入实测',
        title: ft.title,
        deadline: ft.deadline,
        whyRankedHere: ft.whyRankedHere,
        redlineCount: ft.dynamicRedlines.length,
        status,
        keyEvidence: {
          id: `ev-${ft.id}`,
          caseId: 'sceneC',
          source: 'memo',
          targetId: 'c-memo-1',
          label: '现场原话摘录',
          quote: ft.reconciliationNote,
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
        projectTag: '对内商务点火',
        title: '发商务闫姐 · 一次核清「望桐单桥含差旅 + 砚湖单次坝检 + 湾屿单套科研价」',
        deadline: '今日 18:00 下班前必发',
        whyRankedHere:
          '排第 1 顺位：你点发送仅需 10 秒，晚发半小时闫姐下班，下游 3 份客户报价单将全部卡死',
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
        projectTag: 'CT-26107 湾屿理工',
        title: '回工程魏巍 15:29 微信 · 答复同步实验场景并索取双固件 CSV 样表 & 预占 12/28 样机',
        deadline: '今日下班前点火',
        whyRankedHere:
          '排第 1 顺位：接续阿巍 15:29 悬而未回的微信提问，先让他查双版固件时间戳才能解锁唐沐代码试跑',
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
        projectTag: 'CT-26114 砚湖水库',
        title: '发工具研发组 · 评估 S2 小机械爪靠近拦污栅“被子大缠绕物”边界 & 节后预排',
        deadline: '今日下班前挂号',
        whyRankedHere:
          '排第 1 顺位：研发评估周期最长，今晚先挂号并诚实标注水深缺口，守住周五清杂不乱保底线',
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
        projectTag: 'CT-26110 北洄河桥梁',
        title: '回沅砺贺旭（转袁工例会） · 修复《望桐桥 P07 巡查影像索引》A4 横版白牌 PDF',
        deadline: '贺旭 17:33 刚跨单急催',
        whyRankedHere:
          '排第 2 顺位：客户正在微信上催、零外部依赖且 AI 已调好 A4 横版防裁切 PDF，15 秒秒清减负',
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
        projectTag: 'CT-26114 砚湖水库',
        title: '发砚湖业主邱主任 · 周三调阅局部资料与现场配合人员清单',
        deadline: '明日 12/23 周三下午前硬死线',
        whyRankedHere:
          '排第 3 顺位：直面水库最高拍板人且含 3 条致命禁忌（禁提钱/禁公司介绍/禁要整套保密底片），宜在点火后定神核发',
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
        projectTag: 'CT-26107 湾屿理工',
        title: '发湾屿理工唐沐博士 · 无烧字纯净双流方案 + 25fps 时间戳 CSV & Python 脚本',
        deadline: '周五午饭前技术生死线',
        whyRankedHere:
          '排第 3 顺位：技术成单生死线，随信实附无 OSD 烧字对比说明与可运行 Python 逐帧对齐样表',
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
        projectTag: 'CT-26107 湾屿理工',
        title: '发湾屿理工周岚老师课题组群 · 1主+二号机单列拆单报价（避开 48 万单一来源线）',
        deadline: '本周内发小海豹头像群',
        whyRankedHere: aPriceReady
          ? '闫姐已回单套科研核定价（21.5 万），双红线（禁 48 万整单/禁加密附件）校验通过可直接发群'
          : '待商务闫姐核定单套科研价（点上方第 1 顺位向闫姐点火后自动填入 21.5 万解锁）',
        redlineCount: 3,
        status: classifyBuiltinStatus('a-zhou', aZhouRules, aUnitPriceWan),
        keyEvidence: SCENE_A_EVIDENCE.tr0502,
        waitingColleagueHint: '需先向商务闫姐确认高校科研 1 套标准包核定价（严禁按原卡 48 万直接报价）',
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
        projectTag: 'CT-26110 北洄河桥梁',
        title: '私发沅砺贺旭 · 望桐单桥巡查核定价 + S2 自购机渠道单（严禁混入袁工样例）',
        deadline: '核定差旅后私信单发',
        whyRankedHere: bPriceReady
          ? '闫姐已回望桐单桥含差旅底价（3.8 万），渠道双轨物理隔离护栏已就绪，可私发贺旭'
          : '等商务闫姐核定“两桥变单桥+外地差旅”底价（向闫姐点火后自动填入 3.8 万唤醒）',
        redlineCount: 3,
        status: classifyBuiltinStatus('b-he-quote', bHeQuoteRules, bSinglePriceWan),
        keyEvidence: SCENE_B_EVIDENCE.tr2_0158,
        waitingColleagueHint: '原 6.8 万系两座桥未含差旅粗估；需先向闫姐核准单跑望桐桥 1 座含差旅底价',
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
        projectTag: 'CT-26114 砚湖水库',
        title: '回沅砺贺旭 · 砚湖水库一期坝检概算（清杂留空拒保）+ 核对维修框架清单',
        deadline: '12/25 周五 12:00 前（贺旭下午外出）',
        whyRankedHere: cPriceReady
          ? '闫姐已回一期单坝检核定价（4.8 万），且已死守“清杂留空拒保”红线，可提前回贺旭'
          : '等商务闫姐核定一期迎水面接缝单次复查底价（向闫姐点火后自动填入 4.8 万唤醒）',
        redlineCount: 3,
        status: classifyBuiltinStatus('c-he', cHeRules, cPriceWan),
        keyEvidence: EVIDENCE_INDEX.wxHe12,
        waitingColleagueHint: '原卡 16 万泡沫已挤出；需先向闫姐核准仅一期迎水面接缝单检概算',
        xrayInfo: {
          triageFormula: '周五中午前死线 + 依赖商务核价 → 核价回执到达后自动推入待发队列',
          aiLayer: '结合贺旭“实在估不了先空着”微信与邱主任一码归一码态度，拆出清杂并追问维修框架清单',
          codeGuardLayer: '硬拦截“打包试抓/保证清干净”工程越界承诺 + 核价槽防子串篡改正则门禁',
          humanGate: '销售在清杂风险与商务底价双重确认后发给渠道商',
        },
      },
    ];

    const all = [...freeformEntries, ...builtinEntries];

    // 未办结事项按四顺位智能排序置顶；已办结事项沉入底部归档区保持清爽视野
    return all.sort((a, b) => {
      const aDone = a.status === 'done' ? 1 : 0;
      const bDone = b.status === 'done' ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;
      // 新丢入实测未办结项优先置顶方便评审官当场检验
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
  const quickWinPendingCount = useMemo(
    () => pendingEntries.filter((e) => e.tier === 'quick_win').length,
    [pendingEntries],
  );
  const redlineCorePendingCount = useMemo(
    () => pendingEntries.filter((e) => e.tier === 'redline_core').length,
    [pendingEntries],
  );
  const waitingUnlockCount = useMemo(
    () => pendingEntries.filter((e) => e.tier === 'waiting_unlock').length,
    [pendingEntries],
  );

  /* ---------- 完成当前卡片并自动丝滑展开下一急件 ---------- */
  const copyToClipboardSafe = async (text?: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // 浏览器沙箱限制剪贴板时静默容错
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
      window.setTimeout(() => {
        document
          .getElementById(`triage-card-${nextId}`)
          ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 60);
    }
  };

  const handleToggleCompleteBuiltin = async (id: ActionItemId, copyText?: string) => {
    const wasDone = Boolean(completedActions[id]);
    if (wasDone) {
      setCompletedActions((p) => ({ ...p, [id]: false }));
      setExpandedId(id);
      showToast('已撤回办结状态，可继续修改');
      return;
    }

    await copyToClipboardSafe(copyText);
    setCompletedActions((p) => ({ ...p, [id]: true }));

    if (id === 'relay-yan') {
      triggerYanRelayUnlock();
      showToast('已向闫姐发出核价并收到回执：3 份对外报价已自动填价解锁！');
    } else if (id === 'a-wei') {
      triggerWeiRelayUnlock();
      showToast('已回阿巍微信并收到 25fps CSV 样表回执，12/28 样机已锁档！');
    } else if (id === 'c-internal') {
      triggerRdRelayUnlock();
      showToast('已向工具研发组提交评估挂号并锁定节后预排期！');
    } else {
      showToast('已复制合规成品并归档，自动为您展开下一顺位急件');
    }

    advanceToNextPendingAfter(id);
  };

  // 应对多急事并发：10 秒一键连发全部内部点火项，同时踢出阻塞球解锁下游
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
    setExpandedId(nextExternal ? nextExternal.id : 'b-sample');
    showToast('已一键发出 3 条内部协同点火并拿回闫姐核价与阿巍 CSV 样表！');
  };

  const handleQuickFireYanOnly = () => {
    setCompletedActions((p) => ({ ...p, 'relay-yan': true }));
    triggerYanRelayUnlock();
    showToast('已发出闫姐核价并自动回填 3 份对外报价底价！');
  };

  /* ---------- 自由丢入新乱麻 / 突发微信双引擎处理 ---------- */
  const handleDropChaosSubmit = async (rawOverride?: string) => {
    const text = (rawOverride ?? chaosInput).trim();
    if (!text || isParsingChaos) return;
    if (!rawOverride) setChaosInput('');

    // 1. 先检查是否命中已有三案的突发进展或个人排班指令（受控 Agent 联动改排班/水深/配置）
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
        title: '受控 Agent 已完成跨案排班与草稿联动更新',
        steps: [
          '调用工具 [双泳道排班冲突核查] & [案件风险缺口台账]',
          ...liveMutation.mutationsApplied,
        ],
        showCalendarJump: liveMutation.openCanvasTab === 'calendar',
      });
      if (liveMutation.openActionId) {
        setExpandedId(liveMutation.openActionId);
      }
      if (liveMutation.openCanvasTab === 'calendar') {
        setCompanionTab('calendar');
      }
      showToast('已联动更新排班周历与对应待发草稿');
      return;
    }

    // 2. 全新销售现场乱麻：双引擎（有 Key 走满血 DeepSeek JSON 分诊，无 Key 走本地零延迟动态红线编译器）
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
      setExpandedId(task.id);
      setRecentReceipt({
        id: `rcpt-${task.id}`,
        title:
          task.engineUsed === 'deepseek_live'
            ? `已由您自备的 ${llmConfig.model} 实时完成分诊与动态红线编译`
            : '已由本地零延迟引擎完成分诊排序与动态红线编译',
        steps: [
          `分诊定级：归入「${
            task.triageTier === 'fire_first'
              ? '第1顺位·内部点火'
              : task.triageTier === 'redline_core'
                ? '第3顺位·高红线核发'
                : '第2顺位·催办快清'
          }」（${task.whyRankedHere}）`,
          `动态红线：已自动编译 ${task.dynamicRedlines.length} 条实时防爆规则（可在展开卡内点“试一下踩雷拦截”实测）`,
          `排班同步：已写入双泳道周历（${task.deadline}）`,
          ...(fallbackWarning ? [`提示：${fallbackWarning}`] : []),
        ],
      });
      showToast(
        `已生成「${task.clientTitle}」分诊卡并编译 ${task.dynamicRedlines.length} 条动态红线`,
      );
    } finally {
      setIsParsingChaos(false);
    }
  };

  /* ---------- 原话溯源跳转（桌面右侧高亮 / 手机滑出半屏档案 Sheet） ---------- */
  const handleSelectEvidence = (ev: EvidenceRef) => {
    setDossierCaseId(ev.caseId);
    setDossierSource(ev.source);
    setHighlightedTargetId(ev.targetId);
    setActiveEvidence(ev);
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
      showToast('已由实时大模型完成语气微调（仍受确定性红线护栏实时校验）');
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
    setDropzoneOpen(false);
    setChaosInput('');
    setFreeformTasks([]);
    setRecentReceipt(null);
    setColleagueRelayReceipts([]);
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
    showToast('已重置回 12 月 22 日 17:48 初始分诊状态');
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
            showToast(`已办结「${ft.clientTitle}」新事项`);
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
            primaryActionLabel="🔥 复制并发出核价（即刻获取闫姐回执解锁 3 份报价）"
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
            primaryActionLabel="🔥 复制并回复阿巍（获取 CSV 样表并预占 12/28 样机）"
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

  useEffect(() => {
    if (!mobileSheetOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileSheetOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileSheetOpen]);

  const renderCompanionPane = () => (
    <div className="flex h-full flex-col bg-white">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-zinc-200/80 px-4 py-2.5">
        <div role="tablist" aria-label="伴随工作台切换" className="inline-flex rounded-xl bg-zinc-100 p-1">
          <button
            type="button"
            role="tab"
            aria-selected={companionTab === 'calendar'}
            onClick={() => setCompanionTab('calendar')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
              companionTab === 'calendar'
                ? 'bg-white text-zinc-950 shadow-sm'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            <Calendar className="h-3.5 w-3.5" />
            双泳道排班周历
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={companionTab === 'dossier'}
            onClick={() => setCompanionTab('dossier')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
              companionTab === 'dossier'
                ? 'bg-white text-zinc-950 shadow-sm'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            <Mic className="h-3.5 w-3.5" />
            录音与四源原材
          </button>
        </div>

        <button
          type="button"
          onClick={() => setMobileSheetOpen(false)}
          aria-label="关闭抽屉"
          className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-zinc-100 text-zinc-600 hover:bg-zinc-200 lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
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
              setExpandedId(aid);
              setMobileSheetOpen(false);
              window.setTimeout(() => {
                document
                  .getElementById(`triage-card-${aid}`)
                  ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }, 60);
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
            onHighlightTarget={setHighlightedTargetId}
            activeEvidence={activeEvidence}
            showResolvedAsr={showResolvedAsr}
            onToggleResolvedAsr={() => setShowResolvedAsr((v) => !v)}
          />
        )}
      </div>
    </div>
  );

  const hasApiKey = Boolean(llmConfig.apiKey.trim());
  const totalCount = unifiedQueue.length;
  const doneCount = doneEntries.length;

  return (
    <>
      {/* 真实 A4 横向 PDF 打印专用 DOM（window.print() 时独占一页纸） */}
      <PrintOnlyBridgeSheet config={bSampleConfig} />

      <div id="app-screen-shell" className="flex h-dvh flex-col overflow-hidden bg-[#FAFAFA] text-zinc-900">
        {/* 顶栏：品牌身份 + 醒目零风险自备 API Key 入口 + 面试官架构透视开关 */}
        <header className="z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-zinc-200/80 bg-white/95 px-3.5 backdrop-blur sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-zinc-950 text-xs font-bold text-white">
              汐
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-sm font-semibold tracking-tight text-zinc-950">
                  小汐 · 沧汀销售智能分诊助手
                </h1>
                <span className="hidden rounded-md bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] text-zinc-600 md:inline">
                  {SCENE_META.salesOwner} · 12月22日 17:48 刚出砚湖水库
                </span>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {/* 手机端查看周历与录音原材入口 */}
            <button
              type="button"
              onClick={() => setMobileSheetOpen(true)}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50 lg:hidden"
            >
              <Calendar className="h-3.5 w-3.5 text-zinc-500" />
              周历/录音
            </button>

            {/* 零风险自备 DeepSeek Key 状态胶囊 + 一键销毁 */}
            <div className="inline-flex items-center rounded-xl border border-zinc-200 bg-white p-0.5">
              <button
                type="button"
                onClick={() => setByokOpen(true)}
                className={`inline-flex min-h-[30px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                  hasApiKey
                    ? 'bg-emerald-50 text-emerald-900 hover:bg-emerald-100/80'
                    : 'text-zinc-800 hover:bg-zinc-50'
                }`}
              >
                {hasApiKey ? (
                  <>
                    <span className="h-2 w-2 rounded-full bg-emerald-500" />
                    <span className="hidden sm:inline">满血直连：{llmConfig.model}</span>
                    <span className="sm:hidden">AI已连</span>
                  </>
                ) : (
                  <>
                    <KeyRound className="h-3.5 w-3.5 text-amber-600" />
                    <span className="hidden sm:inline">填自备 Key 享满血 AI（零风险内存直连）</span>
                    <span className="sm:hidden">填Key满血AI</span>
                  </>
                )}
              </button>
              {hasApiKey && (
                <button
                  type="button"
                  title="立即从浏览器内存擦除 API Key"
                  onClick={() => {
                    setLlmConfig((prev) => ({ ...prev, apiKey: '' }));
                    showToast('已从当前浏览器内存彻底销毁 API Key');
                  }}
                  className="ml-0.5 rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* 面试官架构 X 光透视一键开关 */}
            <button
              type="button"
              aria-pressed={architectureXray}
              onClick={() => setArchitectureXray((v) => !v)}
              className={`inline-flex min-h-[34px] items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                architectureXray
                  ? 'border-zinc-900 bg-zinc-900 text-emerald-300'
                  : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
              }`}
            >
              <Cpu className="h-3.5 w-3.5" />
              <span className="hidden md:inline">架构透视</span>
            </button>

            <button
              type="button"
              onClick={() => setDesignOpen(true)}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              <BookOpen className="h-3.5 w-3.5 text-zinc-500" />
              <span className="hidden sm:inline">设计说明</span>
            </button>

            <button
              type="button"
              onClick={handleResetAll}
              title="重置回初始演示状态"
              className="inline-flex min-h-[34px] items-center rounded-xl border border-zinc-200 bg-white p-2 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </header>

        {/* 主体双区：左侧全景四顺位智能分诊流 + 右侧伴随双泳道周历与录音原材 */}
        <div className="flex min-h-0 flex-1">
          <main className="flex-1 overflow-y-auto px-3.5 py-5 sm:px-7">
            <div className="mx-auto max-w-[760px] space-y-5 pb-12">
              {/* 面向评审的轻量零风险满血体验引导条 */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-zinc-200/90 bg-white px-4 py-2.5 text-xs shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
                <div className="flex items-center gap-2 text-zinc-700">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                  {hasApiKey ? (
                    <span>
                      <strong>满血实时大模型已就绪：</strong>密钥仅暂存当前标签页内存，浏览器 HTTPS 直连{' '}
                      <code className="rounded bg-zinc-100 px-1 font-mono text-[11px]">
                        {llmConfig.baseUrl}
                      </code>
                      ，刷新即焚。
                    </span>
                  ) : (
                    <span>
                      <strong>双引擎模式：</strong>默认免配即可零延迟体验三案分诊与动态红线；若想实测<strong>任意复杂口语新随记的满血推理</strong>，推荐填入您自备的 DeepSeek API Key（纯内存直连官方接口 · 零泄露风险）。
                    </span>
                  )}
                </div>
                {!hasApiKey && (
                  <button
                    type="button"
                    onClick={() => setByokOpen(true)}
                    className="shrink-0 font-semibold text-zinc-950 underline decoration-zinc-300 underline-offset-2 hover:decoration-zinc-950"
                  >
                    安全填入 API Key →
                  </button>
                )}
              </div>

              {/* 区域 1：随手丢入新现场碎片 / 自由实测舱（把杂乱无章瞬间排成有序能干 + 自动编译动态红线） */}
              <section className="overflow-hidden rounded-2xl border border-zinc-200/90 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5">
                  <div>
                    <h2 className="text-[13.5px] font-semibold text-zinc-950">
                      随手丢入现场碎片 · 自动理序分诊 & 编译动态红线
                    </h2>
                    <p className="mt-0.5 text-xs text-zinc-500">
                      已消化本周水库/桥梁/高校 12 份原材；也可随时粘入客户新发微信或现场自由编一段新客户随记实测
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDropzoneOpen((v) => !v)}
                    className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                      dropzoneOpen
                        ? 'bg-zinc-100 text-zinc-900'
                        : 'bg-zinc-950 text-white hover:bg-zinc-800'
                    }`}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {dropzoneOpen ? '收起输入舱' : '丢入新随记 / 突发微信实测'}
                  </button>
                </div>

                {dropzoneOpen && (
                  <div className="space-y-3 border-t border-zinc-100 bg-zinc-50/60 px-4 py-3.5 sm:px-5">
                    {/* 快捷切换：全新跨项目随记实测 vs 现有三案突发微信联动 */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex rounded-lg bg-zinc-200/70 p-0.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setPresetMode('freeform')}
                          className={`rounded-md px-2.5 py-1 font-medium transition-all ${
                            presetMode === 'freeform'
                              ? 'bg-white text-zinc-950 shadow-sm'
                              : 'text-zinc-600 hover:text-zinc-900'
                          }`}
                        >
                          <Sparkles className="mr-1 inline h-3 w-3 text-amber-500" />
                          一键试测全新客户随记（动态编译红线）
                        </button>
                        <button
                          type="button"
                          onClick={() => setPresetMode('breaking')}
                          className={`rounded-md px-2.5 py-1 font-medium transition-all ${
                            presetMode === 'breaking'
                              ? 'bg-white text-zinc-950 shadow-sm'
                              : 'text-zinc-600 hover:text-zinc-900'
                          }`}
                        >
                          <Radio className="mr-1 inline h-3 w-3 text-emerald-600" />
                          模拟三案突发新微信（联动改排班/草稿）
                        </button>
                      </div>
                    </div>

                    {presetMode === 'freeform' ? (
                      <div className="grid gap-2 sm:grid-cols-2">
                        {FREEFORM_TEST_PRESETS.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            disabled={isParsingChaos}
                            onClick={() => void handleDropChaosSubmit(p.rawText)}
                            className="rounded-xl border border-zinc-200 bg-white p-2.5 text-left transition-colors hover:border-zinc-400 disabled:opacity-50"
                          >
                            <span className="block text-[10.5px] font-semibold text-emerald-700">
                              ✨ {p.badge}（点此直接丢入）
                            </span>
                            <span className="mt-0.5 block text-xs font-medium leading-snug text-zinc-900">
                              {p.label}
                            </span>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="grid gap-2 sm:grid-cols-3">
                        {BREAKING_SIGNAL_PRESETS.map((sig) => (
                          <button
                            key={sig.id}
                            type="button"
                            disabled={isParsingChaos}
                            onClick={() => void handleDropChaosSubmit(sig.rawMessage)}
                            className="rounded-xl border border-zinc-200 bg-white p-2.5 text-left transition-colors hover:border-zinc-400 disabled:opacity-50"
                          >
                            <span className="block text-[10.5px] font-semibold text-zinc-500">
                              📲 {sig.badge}
                            </span>
                            <span className="mt-0.5 block text-xs font-medium leading-snug text-zinc-900">
                              {sig.title}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleDropChaosSubmit();
                      }}
                      className="space-y-2"
                    >
                      <textarea
                        rows={3}
                        value={chaosInput}
                        onChange={(e) => setChaosInput(e.target.value)}
                        placeholder="或者由您现场自由编写任意一段销售拜访随记（例如：刚见完某船厂王总，预算从60万改25万，明天下午前发清单，千万别提去年电池过热的事，价格先别写…）"
                        aria-label="自由输入新销售随记或突发消息"
                        className="w-full rounded-xl border border-zinc-300 bg-white p-3 text-xs leading-relaxed text-zinc-900 outline-none focus:border-zinc-950"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] text-zinc-500">
                          {hasApiKey
                            ? `将使用您自备的 ${llmConfig.model} 实时抽取优先级与动态红线`
                            : '未填 Key 时自动使用本地动态红线编译器（毫秒级响应）；填 Key 可解锁满血大模型'}
                        </span>
                        <button
                          type="submit"
                          disabled={!chaosInput.trim() || isParsingChaos}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-zinc-950 px-4 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800 disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-400"
                        >
                          {isParsingChaos ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              正在分诊并编译红线…
                            </>
                          ) : (
                            <>
                              <Send className="h-3.5 w-3.5" />
                              交给小汐分诊排雷
                            </>
                          )}
                        </button>
                      </div>
                    </form>
                  </div>
                )}

                {/* 最近一次动态解析 / Agent 工具调用轨迹回执 */}
                {recentReceipt && (
                  <div className="border-t border-zinc-100 bg-emerald-50/45 px-4 py-3 text-xs sm:px-5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-zinc-950">✓ {recentReceipt.title}</span>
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
              </section>

              {/* 区域 2：今日战局脉搏条（同天多件急事并发时：全景不慌 + 一键批量内部点火） */}
              <section className="rounded-2xl border border-zinc-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:px-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm font-semibold text-zinc-950">
                        今日急事智能分诊队列
                      </h2>
                      <span className="rounded-full bg-zinc-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-zinc-700">
                        已办 {doneCount}/{totalCount}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-zinc-500">
                      {pendingEntries.length === 0
                        ? '🎉 今日全部急事与红线核发已清零，可以安心下班了！'
                        : '按「先踢球给即将下班同事 → 再秒清催办成品 → 再定神核发高红线甲方件」最优出牌序排列，也可点任意行插队先办'}
                    </p>
                  </div>

                  {fireFirstPending.length > 0 && (
                    <button
                      type="button"
                      onClick={() => void handleBatchFireAllInternal()}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 shadow-sm transition-all hover:bg-amber-400 active:scale-[0.985]"
                    >
                      <Flame className="h-3.5 w-3.5 fill-current" />
                      一键连发 {fireFirstPending.length} 条内部点火（10秒拿回闫姐核价 & 阿巍样表）
                    </button>
                  )}
                </div>

                {/* 四顺位全景分布态势胶囊 */}
                <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
                  <span className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 font-medium text-amber-950">
                    🔥 18:00前先问同事：{fireFirstPending.length} 项
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 font-medium text-sky-950">
                    ⚡ 催办零依赖秒清：{quickWinPendingCount} 项
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-100 px-2.5 py-1 font-medium text-zinc-900">
                    🛡️ 甲方高红线核发：{redlineCorePendingCount} 项
                  </span>
                  {waitingUnlockCount > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 font-medium text-zinc-500">
                      ⏸ 等同事核价回音：{waitingUnlockCount} 项
                    </span>
                  )}
                </div>

                {/* 内部同事回执通知条（展示点火后自动回填解锁的真实联动） */}
                {colleagueRelayReceipts.length > 0 && (
                  <div className="mt-3 space-y-1.5 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-xs text-emerald-950">
                    {colleagueRelayReceipts.map((msg, i) => (
                      <div key={i} className="flex items-start gap-1.5">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        <span>{msg}</span>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* 区域 3：待办全景分诊卡片队列（同屏全可见不盲盒，焦点项就地展开） */}
              <section aria-label="待办分诊队列" className="space-y-2.5">
                {pendingEntries.map((entry) => (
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
                    redlineCount={entry.redlineCount}
                    status={entry.status}
                    expanded={expandedId === entry.id}
                    onToggleExpand={() =>
                      setExpandedId((prev) => (prev === entry.id ? null : entry.id))
                    }
                    keyEvidence={entry.keyEvidence}
                    onSelectEvidence={handleSelectEvidence}
                    waitingColleagueHint={entry.waitingColleagueHint}
                    onQuickFireColleague={
                      entry.status === 'waiting_colleague' ? handleQuickFireYanOnly : undefined
                    }
                    xrayEnabled={architectureXray}
                    xrayInfo={entry.xrayInfo}
                  >
                    {renderEntryBody(entry)}
                  </TriageInlineCard>
                ))}
              </section>

              {/* 已办妥归档区（随时可点开查看或撤回） */}
              {doneEntries.length > 0 && (
                <section aria-label="已办妥事项" className="space-y-2 pt-2">
                  <div className="px-1 text-xs font-semibold text-zinc-400">
                    ✓ 今日已办妥归档（{doneEntries.length} 项 · 点击任一行可复查或撤回）
                  </div>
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
                </section>
              )}

              {/* 区域 4：已自动替林可挡掉 / 免跑省时项 & 三案原项目卡泡沫纠偏写回 CRM */}
              <section className="space-y-3 rounded-2xl border border-zinc-200/90 bg-white p-4 sm:px-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-zinc-900">
                    🌿 已自动替你挡掉的空跑行程（2 项） & 三案 CRM 项目卡泡沫纠偏
                  </h3>
                  <span className="text-[11px] text-zinc-400">点击原话脚标可核对录音与微信依据</span>
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="rounded-xl border border-zinc-100 bg-zinc-50/70 p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-emerald-800">
                        ✓ 免跑省半天 · 12/24 周四上午
                      </span>
                      <button
                        type="button"
                        onClick={() => handleSelectEvidence(EVIDENCE_INDEX.wxQiu2)}
                        className="inline-flex items-center gap-0.5 font-mono text-[10.5px] text-zinc-500 hover:text-zinc-950"
                      >
                        微信 17:10 ↗
                      </button>
                    </div>
                    <p className="mt-1 font-medium text-zinc-900">砚湖水库内部交接班短会无需前往</p>
                    <p className="mt-0.5 text-[11px] text-zinc-500">
                      邱主任确认“不用专门跑过来”，已释放周四档期。
                    </p>
                  </div>

                  <div className="rounded-xl border border-zinc-100 bg-zinc-50/70 p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-emerald-800">
                        ✓ 已拦盲目进场 · 北洄河望桐桥
                      </span>
                      <button
                        type="button"
                        onClick={() => handleSelectEvidence(SCENE_B_EVIDENCE.tr2_0038)}
                        className="inline-flex items-center gap-0.5 font-mono text-[10.5px] text-zinc-500 hover:text-zinc-950"
                      >
                        录音 00:38 ↗
                      </button>
                    </div>
                    <p className="mt-1 font-medium text-zinc-900">叫停未批先进场，改交 1 页白牌样例</p>
                    <p className="mt-0.5 text-[11px] text-zinc-500">
                      避免工程组白跑一趟外地，待袁工例会过审后再排期。
                    </p>
                  </div>
                </div>

                {/* 三案 CRM 纠偏一键写回条 */}
                <div className="divide-y divide-zinc-100 rounded-xl border border-zinc-200/80">
                  {CASE_ORDER.map((cid) => {
                    const bundle = CASE_BUNDLES[cid];
                    const diffs =
                      cid === 'sceneC' ? cCrmDiffs : cid === 'sceneB' ? bCrmDiffs : aCrmDiffs;
                    const synced = crmSyncedMap[cid];
                    const isOpen = expandedCrmCase === cid;

                    return (
                      <div key={cid} className="px-3.5 py-2.5 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setExpandedCrmCase(isOpen ? null : cid)}
                            className="inline-flex items-center gap-1.5 text-left font-medium text-zinc-800 hover:text-zinc-950"
                          >
                            <span>{bundle.avatarEmoji}</span>
                            <span className="font-semibold">{bundle.shortTitle}</span>
                            <span className="font-mono text-[11px] text-zinc-400">
                              {bundle.projectCode}
                            </span>
                            <span className="text-[11px] text-zinc-500">
                              （挤出旧卡泡沫 {diffs.length} 处）
                            </span>
                            {isOpen ? (
                              <ChevronUp className="h-3.5 w-3.5 text-zinc-400" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              const next = !synced;
                              setCrmSyncedMap((p) => ({ ...p, [cid]: next }));
                              showToast(
                                next
                                  ? `已将 ${bundle.projectCode} 纠偏后实况写回系统项目卡`
                                  : '已撤回项目卡更新',
                              );
                            }}
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                              synced
                                ? 'bg-emerald-100 text-emerald-900'
                                : 'bg-zinc-900 text-white hover:bg-zinc-800'
                            }`}
                          >
                            {synced && <Check className="h-3 w-3" />}
                            {synced ? '已写回 CRM' : '一键更新项目卡'}
                          </button>
                        </div>

                        {isOpen && (
                          <div className="mt-2 space-y-2 border-t border-zinc-100 pt-2">
                            {diffs.map((d) => (
                              <div key={d.field} className="rounded-lg bg-zinc-50 p-2">
                                <div className="flex items-center justify-between">
                                  <span className="font-semibold text-zinc-800">{d.field}</span>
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
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          </main>

          {/* 右侧伴随画布：桌面（lg >= 1024px）常驻双泳道周历与录音原材；手机端仅挂载单实例 Bottom Sheet */}
          {isDesktopLg ? (
            <aside
              aria-label="排班周历与四源原材档案"
              className="h-[calc(100dvh-3.5rem)] w-[450px] shrink-0 border-l border-zinc-200/80 bg-white xl:w-[500px]"
            >
              {renderCompanionPane()}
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
                  aria-label="排班周历与录音原材抽屉"
                  onClick={(e) => e.stopPropagation()}
                  className="flex h-[85dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl"
                >
                  <div className="flex justify-center pt-2">
                    <span className="h-1.5 w-10 rounded-full bg-zinc-300" />
                  </div>
                  <div className="min-h-0 flex-1">{renderCompanionPane()}</div>
                </div>
              </div>
            )
          )}
        </div>

        {toastMsg && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none fixed bottom-6 left-1/2 z-50 flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-2xl bg-zinc-950 px-4 py-2.5 text-xs font-medium text-white shadow-xl"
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
            showToast(
              cfg.apiKey
                ? `已启用自备 ${cfg.model} 满血直连（仅存当前页内存）`
                : '已切换回本地零延迟动态编译引擎',
            );
          }}
        />
      </div>
    </>
  );
}
