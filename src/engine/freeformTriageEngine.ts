import { callOpenAiCompatibleChat, type LlmConfig } from '../ai/llmClient';
import type {
  CalendarDayKey,
  DynamicRedlineSpec,
  EvidenceRef,
  FreeformTriageTask,
  GuardrailRuleResult,
  LandmineChip,
  SwimlaneEvent,
  TriageTier,
} from '../types/copilot';
import { PRICE_SLOT_TOKEN, isValidPositivePrice } from './draftComposer';

export interface FreeformSamplePreset {
  id: string;
  badge: string;
  label: string;
  rawText: string;
}

export const FREEFORM_TEST_PRESETS: FreeformSamplePreset[] = [
  {
    id: 'preset-windpower',
    badge: '跨项目自由实测样本 1',
    label: '东海海上风电：预算90万砍到38万 + 禁提去年南海进水 + 先问研发防腐价',
    rawText:
      '刚见完东海海上风电运维部张总，原以为预算90万买两套S2，现场才知道今年只批了38万先采1套标配。明天下午4点前要给张总发一份桩基海生物巡检清单，千万别提去年南海样机进水返修的事，价格也先别写在给技术部的清单里；另外得赶在今天下班前先问下研发同事加防海生物涂层要加多少钱。',
  },
  {
    id: 'preset-port',
    badge: '跨项目自由实测样本 2',
    label: '澄江港务局：周五中午前发码头录像索引 + 禁放公司Logo + 禁承诺清淤',
    rawText:
      '澄江港务局陈科长刚发微信：周五中午前先把3号码头沉箱水下录像做一页目录发他报会，别放你们公司Logo，也千万不要写能顺带包清淤泥的承诺，周四上午他们内部安全会不用我过去跑一趟了。',
  },
];

// 通用高频泛词停用表：防止把“承诺/设备/方案/清单”本身误编译为违禁词造成误杀
const GENERIC_STOPWORDS = new Set([
  '承诺',
  '方案',
  '项目',
  '设备',
  '样机',
  '机器',
  '情况',
  '问题',
  '事情',
  '材料',
  '清单',
  '目录',
  '内容',
  '文件',
  '报告',
  '产品',
  '系统',
  '服务',
  '公司',
  '我们',
  '你们',
  '咱们',
  '客户',
  '领导',
  '同事',
  '上次',
  '去年',
  '上个月',
  '之前',
  '能顺带',
  '顺带',
]);

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function splitIntoClauses(text: string): string[] {
  return text
    .split(/(?:[，。；！？、\n]+|(?:\s*(?:但是|但|不过|只是|然而)\s*))/g)
    .map((s) => s.trim())
    .filter(Boolean);
}

function inferCalendarSlot(text: string): {
  dayKey: CalendarDayKey;
  deadlineLabel: string;
  timeSlot: string;
} {
  const clockMatch = text.match(/(?:上午|下午|中午|傍晚|晚上)?\s*\d{1,2}\s*(?:点半|点|:\d{2})\s*前?/);
  const timePart =
    clockMatch?.[0]?.trim() ??
    (/中午前/.test(text) ? '12:00 前' : /下午/.test(text) ? '下午前' : '当日内');

  if (/明天|明日|周三|23\s*[日号]/.test(text)) {
    return {
      dayKey: '12/23',
      deadlineLabel: `明日 12/23 周三 ${timePart}`,
      timeSlot: timePart,
    };
  }
  if (/后天|周四|24\s*[日号]/.test(text)) {
    return {
      dayKey: '12/24',
      deadlineLabel: `12/24 周四 ${timePart}`,
      timeSlot: timePart,
    };
  }
  if (/周五|25\s*[日号]/.test(text)) {
    return {
      dayKey: '12/25',
      deadlineLabel: `12/25 周五 ${timePart}`,
      timeSlot: timePart,
    };
  }
  if (/下周|元旦|节后|28|29|30|31/.test(text)) {
    return {
      dayKey: '12/28+',
      deadlineLabel: `下周排期 · ${timePart}`,
      timeSlot: timePart,
    };
  }
  return {
    dayKey: '12/22',
    deadlineLabel: `今日 12/22 ${/下班前/.test(text) ? '18:00 下班前' : timePart}`,
    timeSlot: /下班前/.test(text) ? '18:00前' : timePart,
  };
}

function cleanKeywordCandidate(phrase: string): string[] {
  const cleaned = phrase
    .replace(/^(?:关于|有关|上次|去年|上个月|之前|你们|咱们|我们|任何|具体|那个|那件|这件|能顺带|顺带)+/g, '')
    .replace(/(?:的事(?:情|儿)?|的问题|的故障|的承诺|那块|部分|字样|内容|信息|哈|吧|了)+$/g, '')
    .trim();

  if (!cleaned) return [];
  const tokens = new Set<string>();

  const pushIfSpecific = (candidate: string) => {
    const c = candidate.trim();
    if (c.length >= 2 && c.length <= 14 && !GENERIC_STOPWORDS.has(c)) {
      tokens.add(c);
    }
  };

  pushIfSpecific(cleaned);

  // 提取高辨识度故障/行为/专有名词词根（如“南海样机进水返修” -> “南海”、“进水”、“返修”、“进水返修”）
  const highSignalFaultMatch = cleaned.match(
    /(?:进水|漏水|返修|宕机|故障|断缆|过热|炸机|事故|投诉|延期|罚款|清淤泥|包清淤|清淤|加密|单一来源)/g,
  );
  if (highSignalFaultMatch) {
    for (const m of highSignalFaultMatch) {
      pushIfSpecific(m);
    }
  }

  // 按通用设备词与虚词切分出前后专有实体词（如“南海样机进水返修”切出“南海”与“进水返修”）
  const splitEntities = cleaned
    .split(/(?:的|和|与|或|以及|还有|顺带|样机|设备|机器|系统|上次|去年|上个月)/g)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);

  for (const part of splitEntities) {
    pushIfSpecific(part.slice(0, 10));
    if (part.length >= 4) {
      pushIfSpecific(part.slice(0, 2));
      pushIfSpecific(part.slice(-2));
    }
  }

  return Array.from(tokens).slice(0, 6);
}

/**
 * 从任意自由销售随记中动态编译红线规格（零后端 0ms 执行）
 */
export function compileDynamicRedlinesFromText(rawText: string): DynamicRedlineSpec[] {
  const specs: DynamicRedlineSpec[] = [];
  const clauses = splitIntoClauses(rawText);

  let idx = 0;
  for (const clause of clauses) {
    // 1. 识别“价格先别写 / 别提价格 / 不要放报价”
    if (
      /(?:价格|报价|金额|多少钱|费用).*(?:先别|别写|不要|不放|别放|暂不|往后|免提|禁提|不写)/.test(
        clause,
      ) ||
      /(?:先别|别写|不要|不放|别放|千万别|严禁|禁止|切勿|不得)[^，。；]{0,8}(?:提|写|放|聊|报|说|谈)?[^，。；]{0,6}(?:价格|报价|金额|费用)/.test(
        clause,
      )
    ) {
      if (!specs.some((s) => s.forbidAnyPrice)) {
        idx += 1;
        specs.push({
          ruleId: `dyn-no-price-${idx}`,
          title: '动态红线：严禁在当前材料中夹带价格或报价数字',
          forbiddenKeywords: ['报价', '总价', '单价', '优惠价'],
          forbidAnyPrice: true,
          severity: 'block',
          rationale: `系统已从您的原始随记中提取出客户价格忌讳（「${clause}」），自动锁定金额词与报价试探。`,
          sourceQuote: clause,
        });
      }
      continue;
    }

    // 2. 识别通用禁忌句式（支持“千万别说/禁止提及/别在清单里写/千万不要向张总提”等介词结构）
    const tabooMatch = clause.match(
      /(?:千万别|切勿|切忌|严禁|禁止|不准|不可|不得|绝对不要|千万不要|先别|别|不要|不能|忌)(?:再)?(?:在[^，。；]{1,8}?里|向[^，。；]{1,6}?|跟[^，。；]{1,6}?|对[^，。；]{1,6}?|给[^，。；]{1,6}?)?(?:提|提及|说|讲|谈|透露|写|放|发|出现|承诺|打包|夹带|露|带|挂|印)([^，。；！？\n]{2,24})/,
    );
    if (tabooMatch?.[1]) {
      const rawTarget = tabooMatch[1].trim();
      // 排除“不用我过去跑一趟”这类免跑语句
      if (/过去|跑一趟|专门来|到场|参加/.test(rawTarget)) continue;

      const keywords = cleanKeywordCandidate(rawTarget);
      if (/logo|公司名|署名|抬头/i.test(rawTarget)) {
        keywords.push('沧汀', 'Logo', '沧汀水下科技');
      }
      const uniqueKeywords = Array.from(new Set(keywords)).filter(
        (k) => k.length >= 2 && !GENERIC_STOPWORDS.has(k),
      );

      if (uniqueKeywords.length > 0) {
        idx += 1;
        specs.push({
          ruleId: `dyn-taboo-${idx}`,
          title: `动态红线：严禁触碰「${rawTarget.slice(0, 15)}」`,
          forbiddenKeywords: uniqueKeywords,
          severity: 'block',
          rationale: `自动编译自原始记录：「${clause}」。一旦待发正文中出现相关表述（${uniqueKeywords
            .slice(0, 3)
            .join(' / ')}）将立即拦截。`,
          sourceQuote: clause,
        });
      }
    }
  }

  // 3. 预算缩水保护红线（支持“原以为预算90万...只批了38万”及“预算从60万改25万”）
  const budgetDropMatch = rawText.match(
    /(?:原以为|原定|原本|上次|预算|经费|总价|额度)[^。；\n]{0,12}?(?:从|由)?\s*(\d+(?:\.\d+)?)\s*万[^。；\n]{0,24}?(?:只批了|砍到|砍成|只剩|改成|改为|改|缩到|实际只有|降到)\s*(\d+(?:\.\d+)?)\s*万/,
  );
  if (budgetDropMatch) {
    const oldWan = budgetDropMatch[1];
    const newWan = budgetDropMatch[2];
    if (oldWan !== newWan) {
      specs.push({
        ruleId: `dyn-old-budget-${oldWan}`,
        title: `动态红线：严禁按已作废旧预算（${oldWan} 万）整单报价`,
        forbiddenKeywords: [`${oldWan}万`, `${oldWan} 万`],
        severity: 'block',
        rationale: `现场已纠偏真实可用额度为 ${newWan} 万，继续按原 ${oldWan} 万口径报价将直接偏离客户审批现实。`,
        sourceQuote: budgetDropMatch[0],
      });
    }
  }

  return specs;
}

/**
 * 对动态编译出的红线进行分句否定感知校验（支持“按您要求不提XX”免责句不误判，“但随信附上XX”精准阻断）
 */
export function evaluateDynamicRedlines(
  draftText: string,
  specs: DynamicRedlineSpec[],
  requiresPriceSlot: boolean,
  verifiedPriceWan: string,
): GuardrailRuleResult[] {
  const results: GuardrailRuleResult[] = [];
  const clauses = splitIntoClauses(draftText);

  for (const spec of specs) {
    const syntheticEvidence: EvidenceRef = {
      id: `ev-${spec.ruleId}`,
      caseId: 'sceneC',
      source: 'memo',
      targetId: 'c-memo-1',
      label: '新丢入原话锚点',
      quote: spec.sourceQuote,
    };

    if (spec.forbidAnyPrice) {
      const activeClauses = clauses.filter(
        (c) =>
          !/(?:不提|不写|不放|不含|暂不|先不|省略|不附带).*(?:价格|报价|金额|费用)|(?:价格|报价|费用).*(?:往后|另行|暂不|不放)/.test(
            c,
          ),
      );
      const joined = activeClauses.join('；');
      const priceHits: string[] = [];
      const amtMatch = joined.match(
        /(?:(?:\d+(?:\.\d+)?|[一二三四五六七八九十百千万两]+)\s*(?:万元|万块|万左右|万|[wW]\b))|\d{3,}\s*元/,
      );
      if (amtMatch?.[0]) priceHits.push(amtMatch[0]);
      for (const kw of spec.forbiddenKeywords) {
        if (joined.toLowerCase().includes(kw.toLowerCase())) {
          priceHits.push(kw);
        }
      }
      results.push({
        ruleId: spec.ruleId,
        title: spec.title,
        passed: priceHits.length === 0,
        severity: spec.severity,
        matchedTerms: Array.from(new Set(priceHits)),
        rationale: spec.rationale,
        evidence: syntheticEvidence,
      });
      continue;
    }

    const hits: string[] = [];
    for (const kw of spec.forbiddenKeywords) {
      const kwRegex = new RegExp(escapeRegExp(kw), 'i');
      const offendingClause = clauses.find((c) => {
        if (!kwRegex.test(c)) return false;
        const negated = new RegExp(
          `(?:不提|不写|不放|不含|隐去|去掉|绝不|不做|不承诺|未提)[^，。；]{0,10}${escapeRegExp(kw)}`,
          'i',
        ).test(c);
        return !negated;
      });
      if (offendingClause) {
        hits.push(kw);
      }
    }

    results.push({
      ruleId: spec.ruleId,
      title: spec.title,
      passed: hits.length === 0,
      severity: spec.severity,
      matchedTerms: hits,
      rationale: spec.rationale,
      evidence: syntheticEvidence,
    });
  }

  if (requiresPriceSlot) {
    const clean = verifiedPriceWan.trim();
    const valid = isValidPositivePrice(clean);
    const hasPlaceholder = draftText.includes(PRICE_SLOT_TOKEN);
    const hasExact = valid
      ? new RegExp(`(?:^|[^\\d.])${escapeRegExp(clean)}\\s*万(?:元)?(?!\\d)`).test(draftText)
      : false;
    const passed = valid && !hasPlaceholder && hasExact;

    results.push({
      ruleId: 'dyn-price-slot-gate',
      title: '商务/研发核价必填门禁（严禁未核实瞎编数字）',
      passed,
      severity: 'block',
      matchedTerms: passed ? [] : [PRICE_SLOT_TOKEN],
      rationale:
        '原始记录中存在尚未向内部同事核实的价格或加配成本，必须先完成内部核价填入槽位后才允许对外发出。',
      evidence: {
        id: 'ev-dyn-price-slot',
        caseId: 'sceneC',
        source: 'memo',
        targetId: 'c-memo-1',
        label: '新丢入核价卡点',
        quote: '存在待向内部研发/商务确认的费用项，AI 已自动留槽拒绝编造金额。',
      },
    });
  }

  return results;
}

/**
 * 纯前端零延迟自由随记分诊构建器
 */
export function parseFreeformSalesChaosLocally(rawInput: string): FreeformTriageTask {
  const text = rawInput.trim();
  const id = `freeform-${Date.now()}`;
  const now = new Date();
  const createdAt = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  // 1. 提取客户与对接人
  const clientMatch =
    text.match(
      /(?:见完|拜访完?|刚和|收到|联系了?)([^，。；：\n]{2,18}?(?:总|主任|老师|科长|工|经理|院长|博士))/,
    ) ?? text.match(/^([^，。；：\n]{2,16}?(?:总|主任|老师|科长|工|经理))/);
  const clientTitle = clientMatch?.[1]?.trim() || '新丢入现场客户';

  // 2. 提取外部交付时间窗
  const slot = inferCalendarSlot(text);
  const cleanDeadlineWithoutTrailingQian = slot.deadlineLabel.replace(/\s*前$/, '');

  // 3. 识别内部前置点火阻塞
  const internalMatch = text.match(
    /(?:先问下|问一下|问下|找|向)(?:内部|公司)?((?:研发|商务|工程|技术|法务|财务|闫姐|阿巍)[^，。；！？\n]{2,26})/,
  );
  const internalBlockerNote = internalMatch?.[0]?.trim() ?? null;

  // 4. 编译动态红线
  const dynamicRedlines = compileDynamicRedlinesFromText(text);
  const forbidsPrice = dynamicRedlines.some((r) => r.forbidAnyPrice);
  const requiresPriceSlot = Boolean(
    !forbidsPrice && internalBlockerNote && /钱|价|费用|成本|报价/.test(internalBlockerNote),
  );

  // 5. 提取预期纠偏摘要
  const budgetShift =
    text.match(/(?:原以为|原定|原本)[^。；\n]{0,28}?(?:现场|实际|才知道|结果)[^。；\n]{2,36}/) ??
    text.match(/(?:预算|经费|总价)[^，。；\n]{2,24}/);
  const tripSaved = text.match(
    /[^，。；\n]{0,16}(?:不用我?过去|不用跑一趟|免跑|不用专门去)[^，。；\n]{0,10}/,
  );
  const reconciliationNote =
    [
      budgetShift?.[0]?.trim(),
      tripSaved?.[0] ? `免跑释放：${tripSaved[0].trim()}` : null,
    ]
      .filter(Boolean)
      .join(' ｜ ') ||
    `已从原始碎片提炼交付死线（${slot.deadlineLabel}）与 ${dynamicRedlines.length} 条专属红线。`;

  // 6. 计算智能分诊顺位（Triage Tier）与对齐的截止标签
  let triageTier: TriageTier = 'quick_win';
  let displayDeadline = slot.deadlineLabel;
  let whyRankedHere = `客户明确要求 ${slot.deadlineLabel} 交付，AI 已备妥合规初稿可快速办结`;

  if (internalBlockerNote && /下班前|今天|今晚|先问/.test(text)) {
    triageTier = 'fire_first';
    displayDeadline = `今日 18:00 前先点火（客户死线：${slot.deadlineLabel}）`;
    whyRankedHere = `存在内部跨部门前置卡点（「${internalBlockerNote}」），需赶在 18:00 下班前先花 10 秒踢球给同事`;
  } else if (dynamicRedlines.length > 0) {
    triageTier = 'redline_core';
    whyRankedHere = `直面客户关键交付且含 ${dynamicRedlines.length} 条高压禁忌红线，已排雷置顶待您定神核发`;
  }

  // 7. 生成合规待发初稿（避免“下午4点前 前”叠字）与一键踩雷测试芯片
  const priceLine = forbidsPrice
    ? '\n（注：按您嘱咐，本份技术清单仅列明客观巡检项与配合要素，暂不附带任何商务价格信息。）'
    : requiresPriceSlot
      ? `\n- 专项配置核定费用：${PRICE_SLOT_TOKEN}（待内部核准后填入）`
      : '';

  const draft = `${clientTitle}您好，按咱们最新沟通的实际情况，我先把梳理后的执行要点与配合清单发您核对：

1. 本期聚焦范围：严格按现场确认的优先范围推进，确保与您当前计划及审批口径完全一致；
2. 交付与时间安排：按约定于 ${cleanDeadlineWithoutTrailingQian} 前完成材料对齐，后续现场排期听您通知配合。${priceLine}${
    internalBlockerNote
      ? `\n\n--- [附：给内部同事的 10 秒协同追问] ---\n同事你好，${clientTitle}项目急需确认一项参数：${internalBlockerNote}，麻烦下班前帮我核一下回我哈！`
      : ''
  }`;

  const landmines: LandmineChip[] = dynamicRedlines.map((spec, i) => {
    const sampleBadWord = spec.forbidAnyPrice
      ? '本套方案打包优惠报价 38 万元整。'
      : `另外顺便补充说明一下${spec.forbiddenKeywords[0]}的相关情况。`;
    return {
      id: `${id}-lm-${i}`,
      label: `+ 试踩动态红线：故意写入「${spec.forbidAnyPrice ? '38万元报价' : spec.forbiddenKeywords[0]}」`,
      injectedText: `\n${sampleBadWord}`,
    };
  });

  const calendarEvent: SwimlaneEvent = {
    id: `ev-${id}`,
    dayKey: slot.dayKey,
    lane: 'personal',
    timeSlot: slot.timeSlot,
    title: `${clientTitle} · 现场新丢入待办`,
    subtitle: reconciliationNote.slice(0, 48),
    status: tripSaved ? 'freed' : 'custom_added',
    projectShort: '新丢入实测',
  };

  return {
    id,
    createdAt,
    engineUsed: 'local_compiler',
    rawInput: text,
    clientTitle,
    recipientBadge: `新丢入现场碎片 · ${clientTitle}`,
    title: `跟进「${clientTitle}」现场新需求${internalBlockerNote ? '（含内部前置点火）' : ''}`,
    deadline: displayDeadline,
    triageTier,
    whyRankedHere,
    reconciliationNote,
    internalBlockerNote,
    requiresPriceSlot,
    verifiedPriceWan: '',
    draft,
    initialDraft: draft,
    dynamicRedlines,
    landmines,
    completed: false,
    calendarEvent,
  };
}

/**
 * 满血实时大模型（DeepSeek / OpenAI 兼容）自由随记分诊与动态红线抽取器
 * 若网络失败或返回格式异常，100% 安全平滑回退至本地编译器，绝不丢失用户当前输入。
 */
export async function parseFreeformSalesChaosDualEngine(
  rawInput: string,
  llmConfig: LlmConfig,
): Promise<{ task: FreeformTriageTask; fallbackWarning?: string }> {
  const localBase = parseFreeformSalesChaosLocally(rawInput);
  if (!llmConfig.apiKey.trim()) {
    return { task: localBase };
  }

  const systemPrompt = `你是沧汀水下科技销售秘书「小汐」的智能分诊与动态红线编译大脑。
请从用户丢入的杂乱销售随记/微信聊天中，输出严格的 JSON（不要包裹 Markdown 代码块，只输出合法 JSON 对象）：
{
  "clientTitle": "客户简称与对接人（如：东海海上风电 · 张总）",
  "title": "一句话可执行待办标题（18字内）",
  "deadlineLabel": "明确截止时间窗（如：明日下午 16:00 前）",
  "triageTier": "fire_first | quick_win | redline_core 之一（若需赶在同事下班前先问内部研发/商务则选 fire_first；若含客户致命禁忌红线选 redline_core；否则选 quick_win）",
  "whyRankedHere": "为什么排在这个优先顺位（35字内，体现阻塞链或红线风险）",
  "reconciliationNote": "原预期 vs 现场真相纠偏与免跑提取（50字内）",
  "internalBlockerNote": "若需先问内部同事（研发/商务/工程）请写明追问点，否则填 null",
  "forbidAnyPrice": false,
  "requiresPriceSlot": false,
  "dynamicTaboos": [
    {
      "title": "动态红线标题（如：严禁提及去年南海样机进水返修）",
      "forbiddenKeywords": ["南海", "进水", "返修"],
      "rationale": "为什么不能提（结合客户原话）",
      "sourceQuote": "触发该红线的原文片段"
    }
  ],
  "safeDraft": "可直接复制发出的得体微信正文（必须100%避开所有forbiddenKeywords禁忌词；若requiresPriceSlot为true且forbidAnyPrice为false，金额处必须原样写入占位符【待填入商务核定金额】；严禁编造未经核定的报价数字）"
}`;

  try {
    const rawJson = await callOpenAiCompatibleChat({
      config: llmConfig,
      system: systemPrompt,
      user: rawInput,
      timeoutMs: 22000,
    });

    const cleaned = rawJson
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    const parsed = JSON.parse(cleaned) as {
      clientTitle?: string;
      title?: string;
      deadlineLabel?: string;
      triageTier?: TriageTier;
      whyRankedHere?: string;
      reconciliationNote?: string;
      internalBlockerNote?: string | null;
      forbidAnyPrice?: boolean;
      requiresPriceSlot?: boolean;
      dynamicTaboos?: Array<{
        title?: string;
        forbiddenKeywords?: string[];
        rationale?: string;
        sourceQuote?: string;
      }>;
      safeDraft?: string;
    };

    const compiledRedlines: DynamicRedlineSpec[] = [];
    const forbidPrice = Boolean(parsed.forbidAnyPrice);
    if (forbidPrice) {
      compiledRedlines.push({
        ruleId: `llm-no-price-${Date.now()}`,
        title: '动态红线：严禁在当前沟通中提及价格或报价数字',
        forbiddenKeywords: ['报价', '总价', '单价', '优惠价'],
        forbidAnyPrice: true,
        severity: 'block',
        rationale: '大模型从现场记录识别出当前沟通对象忌讳先谈价格，已自动开启金额硬拦截。',
        sourceQuote: rawInput.slice(0, 60),
      });
    }

    if (Array.isArray(parsed.dynamicTaboos)) {
      parsed.dynamicTaboos.forEach((t, idx) => {
        const kws = (t.forbiddenKeywords ?? [])
          .map((k) => k.trim())
          .filter((k) => k.length >= 2 && !GENERIC_STOPWORDS.has(k));
        if (kws.length > 0) {
          compiledRedlines.push({
            ruleId: `llm-taboo-${idx}-${Date.now()}`,
            title: t.title || `动态红线：严禁触碰「${kws[0]}」`,
            forbiddenKeywords: kws,
            severity: 'block',
            rationale: t.rationale || '由实时大模型从客户原话提炼的沟通禁忌。',
            sourceQuote: t.sourceQuote || rawInput.slice(0, 60),
          });
        }
      });
    }

    const finalRedlines =
      compiledRedlines.length > 0 ? compiledRedlines : localBase.dynamicRedlines;
    const finalRequiresPriceSlot = !forbidPrice && Boolean(parsed.requiresPriceSlot ?? localBase.requiresPriceSlot);

    let candidateDraft = parsed.safeDraft?.trim() || localBase.draft;
    if (finalRequiresPriceSlot && !candidateDraft.includes(PRICE_SLOT_TOKEN)) {
      candidateDraft = `${candidateDraft}\n- 核定费用：${PRICE_SLOT_TOKEN}`;
    }

    // 自检大模型初稿是否误触自身提取的红线；若误触则回退至本地零违规初稿确保开箱绿盾
    const selfAudit = evaluateDynamicRedlines(candidateDraft, finalRedlines, false, '');
    if (selfAudit.some((r) => !r.passed)) {
      candidateDraft = localBase.draft;
    }

    const landmines: LandmineChip[] = finalRedlines.map((spec, i) => ({
      id: `${localBase.id}-llm-lm-${i}`,
      label: `+ 试踩动态红线：故意写入「${spec.forbidAnyPrice ? '38万元报价' : spec.forbiddenKeywords[0]}」`,
      injectedText: spec.forbidAnyPrice
        ? '\n随信附上本套方案打包总价 38 万元整。'
        : `\n顺便补充说明一下之前${spec.forbiddenKeywords[0]}的相关情况。`,
    }));

    const tier: TriageTier =
      parsed.triageTier === 'fire_first' ||
      parsed.triageTier === 'quick_win' ||
      parsed.triageTier === 'redline_core'
        ? parsed.triageTier
        : localBase.triageTier;

    return {
      task: {
        ...localBase,
        engineUsed: 'deepseek_live',
        clientTitle: parsed.clientTitle?.trim() || localBase.clientTitle,
        recipientBadge: `DeepSeek 实时拆解 · ${parsed.clientTitle?.trim() || localBase.clientTitle}`,
        title: parsed.title?.trim() || localBase.title,
        deadline: parsed.deadlineLabel?.trim() || localBase.deadline,
        triageTier: tier,
        whyRankedHere: parsed.whyRankedHere?.trim() || localBase.whyRankedHere,
        reconciliationNote: parsed.reconciliationNote?.trim() || localBase.reconciliationNote,
        internalBlockerNote:
          parsed.internalBlockerNote !== undefined
            ? parsed.internalBlockerNote
            : localBase.internalBlockerNote,
        requiresPriceSlot: finalRequiresPriceSlot,
        draft: candidateDraft,
        initialDraft: candidateDraft,
        dynamicRedlines: finalRedlines,
        landmines,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '外部接口调用异常';
    return {
      task: localBase,
      fallbackWarning: `实时 API 调用未成功（${msg}），已无缝切换至本地动态红线编译器完成解析，未丢失任何输入。`,
    };
  }
}
