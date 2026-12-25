import { EVIDENCE_INDEX } from '../data/sceneC';
import type { DecisionState, GuardrailRuleResult } from '../types/copilot';
import { PRICE_SLOT_TOKEN } from './draftComposer';

function collectMatches(text: string, patterns: Array<{ label: string; regex: RegExp }>): string[] {
  const hits = new Set<string>();
  for (const { label, regex } of patterns) {
    const match = text.match(regex);
    if (match?.[0]) {
      hits.add(match[0].length <= 14 ? match[0] : label);
    }
  }
  return Array.from(hits);
}

/**
 * 业主邱主任草稿实时禁忌红线检测引擎
 * 覆盖三条硬红线：
 * 1. 禁附沧汀公司介绍/宣传册（贺工已转两份，邱主任明确反感）
 * 2. 禁早提方案报价/16万等价格字眼（邱主任要求方案价格往后放，且未听过16万）
 * 3. 禁要求微信/网盘外发资料室整套旧片或搬运全套图纸（先剥离“无需外发整套”等合规免责表述，再捕获违规索要）
 */
export function checkQiuGuardrails(draftText: string): GuardrailRuleResult[] {
  const introHits = collectMatches(draftText, [
    { label: '公司介绍', regex: /公司介绍|公司简介|企业介绍|企业简介/ },
    { label: '产品彩页/宣传册', regex: /产品彩页|宣传册|宣传页|宣传资料|产品手册|品牌介绍/ },
    { label: '附沧汀简介', regex: /(?:附上|附带|随信附|发您)[^，。；\n]{0,12}(?:沧汀|我司|我们公司)[^，。；\n]{0,10}(?:介绍|简介|彩页|PPT)/i },
  ]);

  const priceHits = collectMatches(draftText, [
    { label: '16万', regex: /16\s*万|十六万/ },
    { label: '报价/价格', regex: /报价|方案价格|总价|打包价|优惠价|单价/ },
    { label: '费用/万元', regex: /\d+(?:\.\d+)?\s*万元|预算费用|服务费约|初步估算[^，。；\n]{0,8}万/ },
  ]);

  // 剥离明确表示“无需/不用/不要求外发整套”的合规说明分句，避免误伤正向免责声明
  const sanitizedForArchiveCheck = draftText.replace(
    /(?:无需|不用|不必|不要求|不准|不能|严禁)[^，。；\n]*(?:外发|整套|全套)[^，。；\n]*/g,
    '',
  );

  const archiveHits = collectMatches(sanitizedForArchiveCheck, [
    {
      label: '要求外发整套片子',
      regex: /整套[^，。；\n]{0,14}(?:发我|发来|传我|发微信|网盘|外发|打包)|(?:发我|发来|传我|外发|打包发)[^，。；\n]{0,14}整套/,
    },
    {
      label: '索要全套图纸',
      regex: /全套[^，。；\n]{0,10}图纸|(?:整套图纸)[^，。；\n]{0,10}(?:搬|发|带|传)/,
    },
    {
      label: '要求资料室原片线上发来',
      regex: /资料室[^，。；\n]{0,16}(?:打包|发我|发微信|发网盘|传过来)/,
    },
  ]);

  return [
    {
      ruleId: 'qiu-no-intro',
      title: '红线 1｜严禁附带公司介绍或产品宣传册',
      passed: introHits.length === 0,
      severity: 'block',
      matchedTerms: introHits,
      rationale:
        introHits.length === 0
          ? '已剔除企业宣传套话，仅聚焦具体资料年份与配合人员清单。'
          : '代理贺工此前已转过两份介绍，邱主任现场明确表示反感，再次发送会直接降低专业信任度。',
      evidence: EVIDENCE_INDEX.tr0242,
    },
    {
      ruleId: 'qiu-no-price',
      title: '红线 2｜严禁提前试探报价或提及“16 万”',
      passed: priceHits.length === 0,
      severity: 'block',
      matchedTerms: priceHits,
      rationale:
        priceHits.length === 0
          ? '未含任何报价或费用试探字眼，符合业主当前内部短会阶段诉求。'
          : '邱主任明确要求“方案价格往后放”，且从未听过代理口头估的 16 万，向业主越级提价既违背医嘱又破坏渠道关系。',
      evidence: EVIDENCE_INDEX.tr0537,
    },
    {
      ruleId: 'qiu-no-full-export',
      title: '红线 3｜遵守资料室保密规定（禁索要外发整套旧片/全套图纸）',
      passed: archiveHits.length === 0,
      severity: 'block',
      matchedTerms: archiveHits,
      rationale:
        archiveHits.length === 0
          ? '已注明进场时在资料室现场核对，仅请运行班评估是否可截 1-2 张去字局部图。'
          : '邱主任 17:18 微信已拍板“那套片子在资料室，来的时候让人开门，整套不能往外发”，强索外发触犯水库资料管理红线。',
      evidence: EVIDENCE_INDEX.wxQiu4,
    },
  ];
}

/**
 * 代理贺旭草稿职责门禁与防越界检测引擎
 */
export function checkHeGuardrails(
  draftText: string,
  verifiedPriceWan: string,
  decisions: DecisionState,
): GuardrailRuleResult[] {
  const hasUnfilledToken = draftText.includes(PRICE_SLOT_TOKEN);
  const cleanPrice = verifiedPriceWan.trim();
  const isValidNumber = /^\d+(?:\.\d{1,2})?$/.test(cleanPrice) && Number(cleanPrice) > 0;
  const draftContainsVerifiedPrice = isValidNumber && draftText.includes(cleanPrice);
  const pricePassed = isValidNumber && !hasUnfilledToken && draftContainsVerifiedPrice;

  // 检测是否越界承诺“保证清干净 / 包清”
  const sanitizedClearingText = draftText.replace(
    /(?:不敢|不能|无法|不|暂不|切勿|严禁)[^，。；\n]{0,8}(?:写|承诺|保证)?[“"]?(?:保证清干净|包清|全部清完)[”"]?/g,
    '',
  );
  const overcommitHits = collectMatches(sanitizedClearingText, [
    { label: '承诺保证清干净', regex: /保证清干净|确保清干净|包清干净|打包包清|一次全部清完/ },
  ]);
  if (decisions.scopeStrategy === 'bundle_tentative' && overcommitHits.length === 0) {
    overcommitHits.push('Step 2 已选打包试抓（高危）');
  }

  const asksFrameworkList = /框架[^。！？\n]{0,25}(?:清单|范围|名目|哪些)|清单[^。！？\n]{0,20}框架/.test(draftText);

  return [
    {
      ruleId: 'he-price-slot',
      title: '职责门禁｜商务核价必填槽已由销售确认填入（AI 禁编造金额）',
      passed: pricePassed,
      severity: 'block',
      matchedTerms: pricePassed ? [] : [hasUnfilledToken ? PRICE_SLOT_TOKEN : '未填有效核定金额'],
      rationale: pricePassed
        ? `已填入经核定的一期单次坝检概算（${cleanPrice} 万元），无 AI 虚构报价。`
        : '沧汀工程出勤与差旅报价须经商务核定，AI 严禁替销售瞎编数字；请先填入商务核定单价后再复制发送。',
      evidence: EVIDENCE_INDEX.cardAmount,
    },
    {
      ruleId: 'he-no-clearing-overcommit',
      title: '工程风控｜缺水深与工具评估前，严禁承诺“保证清干净”或打包包清',
      passed: overcommitHits.length === 0,
      severity: 'block',
      matchedTerms: overcommitHits,
      rationale:
        overcommitHits.length === 0
          ? '已将拦污栅清杂明确列为“暂空不报”，并解释了缺水深及小夹爪尺寸边界。'
          : '真实水深漏问且 S2 观察级小爪未获研发许可，邱主任亦警告“别让人家先写保证清干净”，打包承诺极易导致违约或水下缠缆事故。',
      evidence: EVIDENCE_INDEX.tr0425,
    },
    {
      ruleId: 'he-verify-framework',
      title: '合规对齐｜追问沅砺既有“维修框架”具体适用清单',
      passed: asksFrameworkList,
      severity: 'warn',
      matchedTerms: asksFrameworkList ? [] : ['缺少维修框架清单追问'],
      rationale: asksFrameworkList
        ? '已包含对维修框架适用名目的核实追问，防止后续查坝无法入账。'
        : '建议保留对“维修框架适用清单”的追问（邱主任现场指出维修框架未必能走查坝资金）。',
      evidence: EVIDENCE_INDEX.tr0425,
    },
  ];
}

/**
 * 内部研发/工具组评估单完整性校验
 */
export function checkInternalGuardrails(draftText: string): GuardrailRuleResult[] {
  const mentionsDepthGap = /水深/.test(draftText);
  const mentionsClawAndTrashRack = /(?:拦污栅|缠绕)/.test(draftText) && /(?:爪|工具|脐带缆)/.test(draftText);

  return [
    {
      ruleId: 'internal-honest-depth-gap',
      title: '信息诚实｜如实标明“真实水深现场漏问待补”',
      passed: mentionsDepthGap,
      severity: 'warn',
      matchedTerms: mentionsDepthGap ? [] : ['未提及水深缺口'],
      rationale: mentionsDepthGap
        ? '已如实向研发同步水深待补状态，避免研发按错误水深评估水压与水流风险。'
        : '请勿遗漏“真实水深待补”说明，以免研发误判水下作业水压与流速条件。',
      evidence: EVIDENCE_INDEX.memo4,
    },
    {
      ruleId: 'internal-trash-rack-boundary',
      title: '工况完整｜包含拦污栅“被子大+旧绳”与小夹爪缠缆风险评估诉求',
      passed: mentionsClawAndTrashRack,
      severity: 'block',
      matchedTerms: mentionsClawAndTrashRack ? [] : ['缺少拦污栅或夹爪边界描述'],
      rationale: mentionsClawAndTrashRack
        ? '已完整传递吕师傅反馈的“被子大缠绕物+旧绳”实况与 S2 小夹爪边界评估项。'
        : '内部评估单需写明拦污栅缠绕物形态与选配夹爪风险点，否则工具组无法给出有效边界意见。',
      evidence: EVIDENCE_INDEX.tr0302,
    },
  ];
}
