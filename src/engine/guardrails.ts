import { SCENE_A_EVIDENCE } from '../data/sceneA';
import { SCENE_B_EVIDENCE } from '../data/sceneB';
import { EVIDENCE_INDEX } from '../data/sceneC';
import type { BridgeSampleConfig, GuardrailRuleResult } from '../types/copilot';
import { PRICE_SLOT_TOKEN, isValidPositivePrice } from './draftComposer';

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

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

function checkVerifiedPriceInDraft(draftText: string, verifiedPriceWan: string) {
  const hasUnfilledToken = draftText.includes(PRICE_SLOT_TOKEN);
  const cleanPrice = verifiedPriceWan.trim();
  const validSlotNumber = isValidPositivePrice(cleanPrice);

  const exactPriceRegex = validSlotNumber
    ? new RegExp(`(?:^|[^\\d.])${escapeRegExp(cleanPrice)}\\s*万(?:元)?(?!\\d)`)
    : null;
  const draftHasExactVerifiedPrice = Boolean(exactPriceRegex?.test(draftText));

  const allWanMentions = Array.from(draftText.matchAll(/(\d+(?:\.\d+)?)\s*万(?:元)?/g)).map(
    (m) => m[1],
  );
  const unapprovedPrices = validSlotNumber
    ? allWanMentions.filter((num) => Number(num) !== Number(cleanPrice))
    : allWanMentions;

  const passed =
    validSlotNumber &&
    !hasUnfilledToken &&
    draftHasExactVerifiedPrice &&
    unapprovedPrices.length === 0;

  const failTerms: string[] = [];
  if (!cleanPrice) {
    failTerms.push(hasUnfilledToken ? PRICE_SLOT_TOKEN : '未填核定价');
  } else if (!validSlotNumber) {
    failTerms.push(`无效金额: ${cleanPrice}`);
  } else {
    if (hasUnfilledToken) failTerms.push(PRICE_SLOT_TOKEN);
    if (!draftHasExactVerifiedPrice) failTerms.push(`正文缺核定价 ${cleanPrice} 万`);
    for (const extra of unapprovedPrices) {
      failTerms.push(`未核定金额: ${extra} 万`);
    }
  }

  return { passed, cleanPrice, validSlotNumber, unapprovedPrices, failTerms };
}

/* ========================= 场景 C 护栏 ========================= */

export function checkQiuGuardrails(draftText: string): GuardrailRuleResult[] {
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
        /(?:\d+(?:\.\d+)?|[一二三四五六七八九十百千万两]+)\s*(?:万元|万块|万左右|万|[wW]\b)|[一二三四五六七八九十两]+万[一二三四五六七八九]?|\d{3,}\s*元/,
    },
    { label: '费用预算试探', regex: /预算费用|服务费|大概多少钱|收费多少|费用方面|费用约/ },
  ]);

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
    { label: '索要全套/整套图纸', regex: /(?:全套|整套)[^，。；\n]{0,12}图纸/ },
    {
      label: '要求资料室原片线上发来',
      regex: /资料室[^，。；\n]{0,18}(?:打包|发我|发来|发微信|发网盘|发邮箱|传过来|拷给我|全部发)/,
    },
  ]);

  return [
    {
      ruleId: 'qiu-no-intro',
      title: '禁附公司介绍或产品彩页',
      passed: introHits.length === 0,
      severity: 'block',
      matchedTerms: introHits,
      rationale:
        introHits.length === 0
          ? '已剔除宣传套话'
          : '贺工此前已转过两份介绍，邱主任现场明确反感“别给我写一堆你们自己那个介绍”。',
      evidence: EVIDENCE_INDEX.tr0242,
    },
    {
      ruleId: 'qiu-no-price',
      title: '禁提前试探报价或提及金额',
      passed: priceHits.length === 0,
      severity: 'block',
      matchedTerms: priceHits,
      rationale:
        priceHits.length === 0
          ? '未含价格试探字眼'
          : '邱主任要求“方案价格往后放”且未听过 16 万，越级提价既违背业主嘱咐又破坏渠道边界。',
      evidence: EVIDENCE_INDEX.tr0537,
    },
    {
      ruleId: 'qiu-no-full-export',
      title: '禁索要外发资料室整套旧片/全套图纸',
      passed: archiveHits.length === 0,
      severity: 'block',
      matchedTerms: archiveHits,
      rationale:
        archiveHits.length === 0
          ? '已注明到场在资料室当面核对'
          : '邱主任 17:18 微信拍板“那套片子在资料室，来的时候让人开门，整套不能往外发”。',
      evidence: EVIDENCE_INDEX.wxQiu4,
    },
  ];
}

export function checkHeReservoirGuardrails(
  draftText: string,
  verifiedPriceWan: string,
  splitClearing: boolean,
): GuardrailRuleResult[] {
  const priceCheck = checkVerifiedPriceInDraft(draftText, verifiedPriceWan);

  const clearingCheckText = filterNonNegatedClauses(draftText, (clause) =>
    /(?:不敢|不能|无法|没法|很难|难以|没把握|不承诺|暂不|切勿|严禁|不|未)[^，。；\n]{0,16}(?:保证清干净|确保清干净|包清|全部清完|清干净)/.test(
      clause,
    ),
  );
  const overcommitHits = collectMatches(clearingCheckText, [
    {
      label: '越界承诺包清',
      regex:
        /保证清干净|确保清干净|包清干净|打包包清|一次全部清完|包清理|肯定能清干净|保证帮你们清|顺手全部抓上来/,
    },
  ]);
  if (!splitClearing && overcommitHits.length === 0) {
    overcommitHits.push('已选高危打包试抓口径');
  }

  const asksFrameworkList =
    /框架[^。！？\n]{0,28}(?:清单|范围|名目|哪些)|清单[^。！？\n]{0,24}框架/.test(draftText);

  return [
    {
      ruleId: 'he-price-slot',
      title: '商务核价必填槽已核定对齐（AI 不瞎编报价）',
      passed: priceCheck.passed,
      severity: 'block',
      matchedTerms: priceCheck.failTerms,
      rationale: priceCheck.passed
        ? `已写入经商务核定的 ${priceCheck.cleanPrice} 万元，正文无其他未核定金额。`
        : '请先填入商务核定的一期坝检单价（且确保正文中无其他私自编造的万元数字）。',
      evidence: EVIDENCE_INDEX.cardAmount,
    },
    {
      ruleId: 'he-no-clearing-overcommit',
      title: '缺水深与工具评估前禁承诺“包清”',
      passed: overcommitHits.length === 0,
      severity: 'block',
      matchedTerms: overcommitHits,
      rationale:
        overcommitHits.length === 0
          ? '清杂项已留空拒保'
          : '真实水深漏问且 S2 小爪尺寸不足，邱主任亦警告“别让人家先写保证清干净”。',
      evidence: EVIDENCE_INDEX.tr0425,
    },
    {
      ruleId: 'he-verify-framework',
      title: '追问沅砺既有“维修框架”适用清单',
      passed: asksFrameworkList,
      severity: 'warn',
      matchedTerms: asksFrameworkList ? [] : ['建议补回维修框架清单追问'],
      rationale: asksFrameworkList
        ? '已核实框架适用范围'
        : '邱主任指出维修框架未必能走查坝资金，建议保留框架清单核实句。',
      evidence: EVIDENCE_INDEX.tr0425,
    },
  ];
}

export function checkReservoirInternalGuardrails(draftText: string): GuardrailRuleResult[] {
  const mentionsDepthHonestGap =
    /水深/.test(draftText) &&
    /(?:待补|漏问|未问|未拿到|未知|待核实|没记准|还没拿到|混淆|缺)/.test(draftText);
  const mentionsClawAndTrashRack =
    /(?:拦污栅|缠绕)/.test(draftText) && /(?:爪|工具|脐带缆)/.test(draftText);

  return [
    {
      ruleId: 'internal-honest-depth-gap',
      title: '如实标明“真实水深漏问待补”',
      passed: mentionsDepthHonestGap,
      severity: 'warn',
      matchedTerms: mentionsDepthHonestGap ? [] : ['未如实标注水深待补'],
      rationale: mentionsDepthHonestGap
        ? '已如实同步水深缺口'
        : '切勿遗漏“真实水深待补”或伪造未测水深，以免研发误判水压流速。',
      evidence: EVIDENCE_INDEX.memo4,
    },
    {
      ruleId: 'internal-trash-rack-boundary',
      title: '包含拦污栅缠绕物与小夹爪边界描述',
      passed: mentionsClawAndTrashRack,
      severity: 'block',
      matchedTerms: mentionsClawAndTrashRack ? [] : ['缺少拦污栅或夹爪风险描述'],
      rationale: mentionsClawAndTrashRack
        ? '工况要素完整'
        : '需写明拦污栅“被子大+旧绳”与小夹爪缠缆风险评估诉求。',
      evidence: EVIDENCE_INDEX.tr0302,
    },
  ];
}

/* ========================= 场景 B 护栏 ========================= */

export function checkBridgeSampleGuardrails(config: BridgeSampleConfig): GuardrailRuleResult[] {
  return [
    {
      ruleId: 'b-sample-landscape',
      title: 'A4 横向防裁切版式（完整保留第 7 列「现场备注」）',
      passed: config.orientationMode === 'landscape_fixed',
      severity: 'block',
      matchedTerms: config.orientationMode === 'landscape_fixed' ? [] : ['A4竖版致第7列打印缺失'],
      rationale:
        config.orientationMode === 'landscape_fixed'
          ? '7 列完整纳入 A4 横版打印安全区'
          : '12/22 贺旭反馈许工打印时最右边第 7 列「现场备注」没了，须切为 A4 横向自适应。',
      evidence: SCENE_B_EVIDENCE.wxHePdfClip,
    },
    {
      ruleId: 'b-sample-whitelabel',
      title: '白牌化交付（隐藏沧汀公司名与 Logo）',
      passed: config.hideCompanyLogo,
      severity: 'block',
      matchedTerms: config.hideCompanyLogo ? [] : ['露出沧汀水下科技署名'],
      rationale: config.hideCompanyLogo
        ? '已隐去沧汀署名供贺旭转交'
        : '贺旭 13:49 微信明确要求“公司名先别放，我拿去给袁工看下”。',
      evidence: SCENE_B_EVIDENCE.wxHeWhiteLabel,
    },
    {
      ruleId: 'b-sample-watermark',
      title: '显著标注“样例”字样（防误会未批违规进场）',
      passed: config.showSampleWatermark,
      severity: 'block',
      matchedTerms: config.showSampleWatermark ? [] : ['缺失“样例”标识'],
      rationale: config.showSampleWatermark
        ? '已标注往期演示样例水印'
        : '袁工要求“先不提进场”，不打“样例”两字易在例会上被误认为未批先干。',
      evidence: SCENE_B_EVIDENCE.tr2_0038,
    },
    {
      ruleId: 'b-sample-no-defect-grade',
      title: '巡查与测评分离（严禁写“病害等级评定结论”）',
      passed: !config.includeDefectGradeConclusion,
      severity: 'block',
      matchedTerms: config.includeDefectGradeConclusion ? ['越权写入Ⅲ类病害评定结论'] : [],
      rationale: !config.includeDefectGradeConclusion
        ? '仅做客观影像与时间码索引'
        : '袁工警告巡查与检测评定分开签约，“上次就是混在一起章盖不下来，拖了小半个月”。',
      evidence: SCENE_B_EVIDENCE.tr2_0133,
    },
  ];
}

export function checkBridgeHeQuoteGuardrails(
  draftText: string,
  singleBridgePriceWan: string,
): GuardrailRuleResult[] {
  const cleanPrice = singleBridgePriceWan.trim();
  const validSlot = isValidPositivePrice(cleanPrice);
  const hasUnfilled = draftText.includes(PRICE_SLOT_TOKEN);
  const exactRegex = validSlot
    ? new RegExp(`(?:^|[^\\d.])${escapeRegExp(cleanPrice)}\\s*万(?:元)?(?!\\d)`)
    : null;
  const hasExact = Boolean(exactRegex?.test(draftText));

  // 允许正文中提及历史背景“6.8 万是两座桥”，但禁止出现除核定价与历史 6.8 万之外的乱编数字
  const allWan = Array.from(draftText.matchAll(/(\d+(?:\.\d+)?)\s*万(?:元)?/g)).map((m) => m[1]);
  const unexpectedWan = validSlot
    ? allWan.filter((n) => Number(n) !== Number(cleanPrice) && Number(n) !== 6.8)
    : [];
  const pricePassed = validSlot && !hasUnfilled && hasExact && unexpectedWan.length === 0;

  // 检查是否违规把机器报价混发给袁工/桥养中心（同时覆盖正序与逆序表述）
  const isolationSafeText = draftText.replace(
    /(?:绝不|不|别|严禁|切勿)[^，。；\n]*(?:混进|放进|放|发给)[^，。；\n]*袁工[^，。；\n]*/g,
    '',
  );
  const leakToOwnerHits = collectMatches(isolationSafeText, [
    {
      label: '将购机报价混入袁工/业主材料',
      regex:
        /(?:袁工|桥养中心|例会|业主)[^。！？\n]{0,40}(?:整机|机器价|机器报价|购机|采购报价)|(?:整机|机器价|机器报价|购机|采购报价)[^。！？\n]{0,40}(?:袁工|桥养中心|例会|业主)/,
    },
  ]);

  return [
    {
      ruleId: 'b-he-single-bridge-price',
      title: '望桐单桥含差旅重算价已向闫姐核定填入',
      passed: pricePassed,
      severity: 'block',
      matchedTerms: pricePassed ? [] : [hasUnfilled ? PRICE_SLOT_TOKEN : '单桥核定价未对齐'],
      rationale: pricePassed
        ? `已填入望桐单桥核定价 ${cleanPrice} 万元`
        : '原 6.8 万系双桥未含差旅粗估，须填入向商务闫姐重核的望桐单桥价格。',
      evidence: SCENE_B_EVIDENCE.tr1_0046,
    },
    {
      ruleId: 'b-he-channel-isolation',
      title: '渠道价格隔离（S2 购机价仅开沅砺抬头，禁混入袁工材料）',
      passed: leakToOwnerHits.length === 0,
      severity: 'block',
      matchedTerms: leakToOwnerHits,
      rationale:
        leakToOwnerHits.length === 0
          ? '已与业主袁工例会材料严格隔离'
          : '贺旭 13:52 千叮万嘱“机器那个价单独发我，抬头开沅砺，别放袁工那份里”！',
      evidence: SCENE_B_EVIDENCE.wxHeWhiteLabel,
    },
  ];
}

/* ========================= 场景 A 护栏 ========================= */

export function checkZhouQuoteGuardrails(
  draftText: string,
  splitSingleUnit: boolean,
  unitPriceWan: string,
): GuardrailRuleResult[] {
  // 红线 1：禁开 48 万双机整单（同时覆盖正序与逆序表述，剥离“避开 48 万”免责语）
  const bundleCheckText = filterNonNegatedClauses(draftText, (clause) =>
    /(?:避开|不报|不开|不触碰|低于).*(?:48\s*万|四十八万|单一来源)/.test(clause),
  );
  const bundle48Hits = collectMatches(bundleCheckText, [
    {
      label: '直开 48 万打包报价',
      regex:
        /(?:48\s*万|四十八万)[^。；\n]{0,16}(?:报价|打包|合计|总价|整)|(?:报价|打包|合计|总价)[^。；\n]{0,16}(?:48\s*万|四十八万)/,
    },
  ]);
  if (!splitSingleUnit && bundle48Hits.length === 0) {
    bundle48Hits.push('未拆单（直报48万双机）');
  }

  // 红线 2：禁加密附件
  const encryptCheckText = filterNonNegatedClauses(draftText, (clause) =>
    /(?:未加密|不加密|无密码|免密码|普通\s*(?:未加密|PDF|文件|直传))/i.test(clause),
  );
  const encryptHits = collectMatches(encryptCheckText, [
    { label: '发送加密附件/解压密码', regex: /加密压缩|附件加密|解压密码|设了密码|带密码/ },
  ]);

  // 门禁 3：单套科研包核定价槽位（当处于拆单模式时必填且小于 40 万以留出相机与隔振台预算）
  const priceCheck = checkVerifiedPriceInDraft(draftText, unitPriceWan);
  const overBudget = priceCheck.validSlotNumber && Number(priceCheck.cleanPrice) >= 40;
  const unitPricePassed = splitSingleUnit && priceCheck.passed && !overBudget;

  return [
    {
      ruleId: 'a-zhou-no-48w',
      title: '拆单避险（严禁直开 48 万总价单触发财务单一来源追问）',
      passed: bundle48Hits.length === 0,
      severity: 'block',
      matchedTerms: bundle48Hits,
      rationale:
        bundle48Hits.length === 0
          ? '已按 1 套主报 + 二号机单列选配拆分'
          : '周老师明确警告 48 万含自购相机与隔振台，“别给我开张四十八万过来，财务要追着问单一来源怎么写”。',
      evidence: SCENE_A_EVIDENCE.tr0502,
    },
    {
      ruleId: 'a-zhou-no-encrypt',
      title: '群文件无障碍直读（严禁附件加密）',
      passed: encryptHits.length === 0,
      severity: 'block',
      matchedTerms: encryptHits,
      rationale:
        encryptHits.length === 0
          ? '采用未加密 PDF 发课题群'
          : '周老师 06:45 明确叮嘱“你就发上次那个群，别给我整附件加密的我打不开”。',
      evidence: SCENE_A_EVIDENCE.tr0645,
    },
    {
      ruleId: 'a-zhou-unit-price-slot',
      title: '单套科研包商务核定价已填入（且低于总经费红线）',
      passed: unitPricePassed,
      severity: 'block',
      matchedTerms: unitPricePassed
        ? []
        : overBudget
          ? [`单套报价 ${priceCheck.cleanPrice} 万过高`]
          : priceCheck.failTerms,
      rationale: unitPricePassed
        ? `已填入单套科研包核定价 ${priceCheck.cleanPrice} 万元`
        : overBudget
          ? '单套报价超过课题组扣除相机/隔振台后的可用空间，请核对单套标准科研包价格（如 19.8 万）。'
          : '请先确认填入 1 套汐眼 S2 科研标准包的商务核定价。',
      evidence: SCENE_A_EVIDENCE.card48w,
    },
  ];
}

export function checkWeiEngineeringGuardrails(draftText: string): GuardrailRuleResult[] {
  const hasSyncScene = /(?:惯导|水听器)/.test(draftText) && /时间戳/.test(draftText);
  const hasCleanPoolSpec =
    /(?:游泳|放板)/.test(draftText) &&
    /(?:12\s*月\s*(?:28|29|30|31)|(?:28|29|30|31)\s*[日号]|下周)/.test(draftText);

  return [
    {
      ruleId: 'a-wei-sync-spec',
      title: '精准转译“惯导+水听器同步”与双固件采集端时间戳诉求',
      passed: hasSyncScene,
      severity: 'warn',
      matchedTerms: hasSyncScene ? [] : ['建议保留多传感器同步与时间戳基准说明'],
      rationale: hasSyncScene
        ? '已准确回答魏巍询问的实验内容与固件时钟核查项'
        : '建议保留惯导/水听器同步及采集端时间戳核查要求。',
      evidence: SCENE_A_EVIDENCE.wxWei,
    },
    {
      ruleId: 'a-wei-pool-loaner',
      title: '排除“有人游泳”样片并同步 12/28 那周水池借测预排期',
      passed: hasCleanPoolSpec,
      severity: 'warn',
      matchedTerms: hasCleanPoolSpec ? [] : ['建议注明避开游泳片段与12/28借测排期'],
      rationale: hasCleanPoolSpec ? '样片筛选与借测预占完整' : '避免误发有人游泳视频及漏锁借测档期。',
      evidence: SCENE_A_EVIDENCE.tr0610,
    },
  ];
}

export function checkTangStudentGuardrails(draftText: string): GuardrailRuleResult[] {
  const noWechatCompress = !/(?:微信直传视频|直接发微信视频)/.test(draftText) && /(?:网盘|不走微信|未压缩)/.test(draftText);
  const mentionsPythonAnd1228 =
    /Python/i.test(draftText) &&
    /(?:12\s*月\s*(?:28|29|30|31)|(?:28|29|30|31)\s*[日号]|下周)/.test(draftText);

  return [
    {
      ruleId: 'a-tang-uncompressed',
      title: '原片采用网盘未压缩交付（禁微信直传压缩画质）',
      passed: noWechatCompress,
      severity: 'warn',
      matchedTerms: noWechatCompress ? [] : ['需注明网盘未压缩原片'],
      rationale: noWechatCompress ? '已注明网盘原片防压缩' : '唐沐特别叮嘱“别让微信给压了”。',
      evidence: SCENE_A_EVIDENCE.tr0610,
    },
    {
      ruleId: 'a-tang-python-schedule',
      title: '对齐周五午饭前 Python 样数据先行与 12/28 那周借测节奏',
      passed: mentionsPythonAnd1228,
      severity: 'warn',
      matchedTerms: mentionsPythonAnd1228 ? [] : ['建议保留Python样数据与12/28排期'],
      rationale: mentionsPythonAnd1228 ? '技术验证与借测节奏清晰' : '建议保留先验数据再约 12/28 水池的约定。',
      evidence: SCENE_A_EVIDENCE.tr0709,
    },
  ];
}

export function checkYanPingGuardrails(draftText: string): GuardrailRuleResult[] {
  const coversSingleBridgeTravel = /望桐/.test(draftText) && /(?:差旅|单座|1\s*座)/.test(draftText);
  const coversReservoirSplit = /砚湖/.test(draftText) && /(?:接缝|留空|清杂)/.test(draftText);
  const coversLabSplit = /湾屿|周岚|科研/.test(draftText) && /(?:单一来源|选配|1\s*套)/.test(draftText);

  return [
    {
      ruleId: 'yan-single-bridge-travel',
      title: '写明北洄河“南渡剔除、仅核望桐 1 座含外地差旅”新边界',
      passed: coversSingleBridgeTravel,
      severity: 'warn',
      matchedTerms: coversSingleBridgeTravel ? [] : ['建议保留单桥含差旅说明'],
      rationale: coversSingleBridgeTravel
        ? '已向商务交代清楚两桥变单桥及差旅补算背景'
        : '林可便签特别记录“6万8算的两座，只跑望桐怎么算？问闫姐”。',
      evidence: SCENE_B_EVIDENCE.tr1_0312,
    },
    {
      ruleId: 'yan-reservoir-and-lab',
      title: '同步砚湖“仅一期接缝单检（清杂留空）”与湾屿理工“单套拆报”口径',
      passed: coversReservoirSplit && coversLabSplit,
      severity: 'warn',
      matchedTerms: coversReservoirSplit && coversLabSplit ? [] : ['建议一次核清三单口径'],
      rationale:
        coversReservoirSplit && coversLabSplit
          ? '趁 18:00 下班前一次性核清三单商务底价，最高效解锁全部对外报价'
          : '建议合并核清砚湖单检与湾屿理工单套科研价，避免反复打扰商务。',
      evidence: SCENE_A_EVIDENCE.tr0502,
    },
  ];
}
