import { EVIDENCE_INDEX } from '../data/sceneC';
import type { DecisionState, GuardrailRuleResult } from '../types/copilot';
import { PRICE_SLOT_TOKEN, isValidPositivePrice } from './draftComposer';

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * 将文本切分为最小语义子句（以标点、换行及转折词为界），
 * 防止“虽然不用搬全套图纸、但请把整套旧片发我”在同一长句中被免责过滤误吞后半句违规诉求。
 */
function splitIntoClauses(text: string): string[] {
  return text
    .split(/(?:[，。；！？、\n]+|(?:\s*(?:但是|但|不过|只是|然而)\s*))/g)
    .map((s) => s.trim())
    .filter(Boolean);
}

function filterNonNegatedClauses(
  text: string,
  isSafeDisclaimerClause: (clause: string) => boolean,
): string {
  return splitIntoClauses(text)
    .filter((clause) => !isSafeDisclaimerClause(clause))
    .join('；');
}

function collectMatches(text: string, patterns: Array<{ label: string; regex: RegExp }>): string[] {
  const hits = new Set<string>();
  for (const { label, regex } of patterns) {
    const match = text.match(regex);
    if (match?.[0]) {
      const snippet = match[0].trim();
      hits.add(snippet.length <= 16 ? snippet : label);
    }
  }
  return Array.from(hits);
}

/**
 * 业主邱主任草稿实时禁忌红线检测引擎
 * 覆盖三条硬红线，并对每一条均按最小语义分句剔除合规免责表述（如“不发公司介绍 / 方案价格往后放 / 无需外发整套”）。
 */
export function checkQiuGuardrails(draftText: string): GuardrailRuleResult[] {
  // 红线 1：禁附沧汀公司介绍/产品宣传资料
  const introCheckText = filterNonNegatedClauses(draftText, (clause) =>
    /(?:不发|别发|无需|不用|不必|不附|不含|省略|免发).*(?:介绍|简介|彩页|宣传|手册|PPT)|(?:介绍|简介|彩页|宣传|手册|PPT).*(?:不发|免发|省去|就不发|不用发)/i.test(
      clause,
    ),
  );
  const introHits = collectMatches(introCheckText, [
    { label: '公司/产品介绍', regex: /(?:公司|企业|品牌|产品|沧汀|汐眼|S2)\s*(?:介绍|简介)/i },
    { label: '产品彩页/宣传册', regex: /产品彩页|宣传册|宣传页|宣传资料|产品手册|宣传折页|案例\s*PPT|公司\s*PPT/i },
    {
      label: '附企业宣传材料',
      regex: /(?:附上|附带|随信附|顺附)[^，。；\n]{0,14}(?:介绍|简介|彩页|手册|宣传|PPT)/i,
    },
  ]);

  // 红线 2：禁早提方案报价/16万/具体费用（支持阿拉伯数字、中文数字、万/万元/w/元及口语询价）
  const priceCheckText = filterNonNegatedClauses(draftText, (clause) =>
    /(?:不提|不谈|不报|不聊|不含|暂不|先不|无需|不用).*(?:报价|价格|费用|预算|多少钱)|(?:方案价格|报价|价格|费用|预算).*(?:往后放|以后再说|暂不提|先不提|不提|后置)/.test(
      clause,
    ),
  );
  const priceHits = collectMatches(priceCheckText, [
    { label: '16万', regex: /16\s*[万wW]|十六万/ },
    { label: '报价/方案价格', regex: /报价|方案价格|打包价|优惠价|单价|总价|收费标准/ },
    {
      label: '具体金额（万/元）',
      regex:
        /(?:\d+(?:\.\d+)?|[一二三四五六七八九十百千万两]+)\s*(?:万元|万块|万左右|万\b|[wW]\b)|[一二三四五六七八九十两]+万[一二三四五六七八九]?|\d{4,}\s*元/,
    },
    { label: '费用预算试探', regex: /预算费用|服务费|大概多少钱|收费多少|费用方面|费用约/ },
  ]);

  // 红线 3：遵守资料室保密规定（禁索要外发整套旧片/全套图纸）
  const archiveCheckText = filterNonNegatedClauses(draftText, (clause) =>
    /(?:无需|不用|不必|不要求|不准|不能|严禁|不劳|免于).*(?:外发|整套|全套|发我|搬)|(?:整套|全套|资料室).*(?:无需|不用|不必|不要求|不准|不能).*(?:外发|发我|发来|传|搬|带)/.test(
      clause,
    ),
  );
  const archiveHits = collectMatches(archiveCheckText, [
    {
      label: '索要外发整套资料',
      regex:
        /整套[^，。；\n]{0,16}(?:发我|发来|传我|微信|网盘|邮箱|外发|打包|拷给)|(?:发我|发来|传我|外发|打包|拷给)[^，。；\n]{0,16}(?:整套|全套)/,
    },
    {
      label: '索要全套/整套图纸',
      regex: /(?:全套|整套)[^，。；\n]{0,12}图纸/,
    },
    {
      label: '要求资料室原片线上发来',
      regex: /资料室[^，。；\n]{0,18}(?:打包|发我|发来|发微信|发网盘|发邮箱|传过来|拷给我|全部发)/,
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
      title: '红线 2｜严禁提前试探报价或提及金额费用',
      passed: priceHits.length === 0,
      severity: 'block',
      matchedTerms: priceHits,
      rationale:
        priceHits.length === 0
          ? '未含任何报价或费用试探字眼，符合业主当前内部短会阶段诉求。'
          : '邱主任明确要求“方案价格往后放”，且从未听过代理口头估的 16 万；向业主越级提价既违背业主嘱咐又破坏渠道合作边界。',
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
  const validSlotNumber = isValidPositivePrice(cleanPrice);

  // 严格数值词边界 + “万/万元”单位匹配，防止 "4.8" 被篡改为 "14.8" 或单数字 "2" 命中序号 "2." / "S2"
  const exactPriceRegex = validSlotNumber
    ? new RegExp(`(?:^|[^\\d.])${escapeRegExp(cleanPrice)}\\s*万(?:元)?(?!\\d)`)
    : null;
  const draftHasExactVerifiedPrice = Boolean(exactPriceRegex?.test(draftText));

  // 同时扫描正文中出现的所有“xx万(元)”金额，防止保留核定值的同时又在别处私自编造另一笔金额
  const allWanMentions = Array.from(draftText.matchAll(/(\d+(?:\.\d+)?)\s*万(?:元)?/g)).map(
    (m) => m[1],
  );
  const unapprovedPrices = validSlotNumber
    ? allWanMentions.filter((num) => Number(num) !== Number(cleanPrice))
    : allWanMentions;

  const pricePassed =
    validSlotNumber &&
    !hasUnfilledToken &&
    draftHasExactVerifiedPrice &&
    unapprovedPrices.length === 0;

  const priceFailTerms: string[] = [];
  if (!cleanPrice) {
    priceFailTerms.push(hasUnfilledToken ? PRICE_SLOT_TOKEN : '未填写商务核价槽');
  } else if (!validSlotNumber) {
    priceFailTerms.push(`无效金额格式: ${cleanPrice}`);
  } else {
    if (hasUnfilledToken) priceFailTerms.push(PRICE_SLOT_TOKEN);
    if (!draftHasExactVerifiedPrice) priceFailTerms.push(`正文缺失核定价 ${cleanPrice} 万`);
    for (const extra of unapprovedPrices) {
      priceFailTerms.push(`未经核定金额: ${extra} 万`);
    }
  }

  // 检测是否越界承诺“保证清干净 / 包清”
  const clearingCheckText = filterNonNegatedClauses(draftText, (clause) =>
    /(?:不敢|不能|无法|没法|很难|难以|没把握|不承诺|暂不|切勿|严禁|不|未)[^，。；\n]{0,16}(?:保证清干净|确保清干净|包清|全部清完|清干净)/.test(
      clause,
    ),
  );
  const overcommitHits = collectMatches(clearingCheckText, [
    {
      label: '越界承诺清障结果',
      regex:
        /保证清干净|确保清干净|包清干净|打包包清|一次全部清完|包清理|肯定能清干净|保证帮你们清|顺手全部抓上来/,
    },
  ]);
  if (decisions.scopeStrategy === 'bundle_tentative' && overcommitHits.length === 0) {
    overcommitHits.push('Step 2 已选合并打包试抓（高危）');
  }

  const asksFrameworkList =
    /框架[^。！？\n]{0,28}(?:清单|范围|名目|哪些)|清单[^。！？\n]{0,24}框架/.test(draftText);

  const scopeLabel =
    decisions.scopeStrategy === 'split_and_hold_clearing'
      ? '一期单次坝检概算'
      : '打包暂估金额（注：仍受下方清杂风控阻断）';

  return [
    {
      ruleId: 'he-price-slot',
      title: '职责门禁｜商务核价必填槽已由销售确认且与正文一致（AI 禁编造金额）',
      passed: pricePassed,
      severity: 'block',
      matchedTerms: priceFailTerms,
      rationale: pricePassed
        ? `已准确写入经核定的${scopeLabel}（${cleanPrice} 万元），正文中无其他未经核定的虚构金额。`
        : !cleanPrice
          ? '沧汀工程出勤与差旅报价须经商务核定，AI 严禁替销售瞎编数字；请先填入商务核定金额后再复制发送。'
          : !validSlotNumber
            ? '请输入大于 0 的有效金额数字（最多保留两位小数，如 4.8）。'
            : unapprovedPrices.length > 0
              ? `正文中检测到与上方商务核定值（${cleanPrice} 万）不一致的金额（${unapprovedPrices.join('、')} 万），请保持核价口径一致。`
              : `正文中未找到核定金额“${cleanPrice} 万元”，请手动补入对应报价句或点击“重置本页默认草稿”。`,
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
      matchedTerms: asksFrameworkList ? [] : ['建议补回维修框架清单追问'],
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
  const mentionsDepthHonestGap =
    /水深/.test(draftText) &&
    /(?:待补|漏问|未问|未拿到|未知|待核实|没记准|还没拿到|混淆|缺)/.test(draftText);
  const mentionsClawAndTrashRack =
    /(?:拦污栅|缠绕)/.test(draftText) && /(?:爪|工具|脐带缆)/.test(draftText);

  return [
    {
      ruleId: 'internal-honest-depth-gap',
      title: '信息诚实｜如实标明“真实水深现场漏问待补”（禁伪造实测水深）',
      passed: mentionsDepthHonestGap,
      severity: 'warn',
      matchedTerms: mentionsDepthHonestGap ? [] : ['未如实标注水深待补状态'],
      rationale: mentionsDepthHonestGap
        ? '已如实向研发同步水深待补状态，避免研发按错误水深评估水压与水流风险。'
        : '请如实注明“真实水深待补/未拿到实数”，切勿遗漏水深缺口或填写未经核实的水深数值。',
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
