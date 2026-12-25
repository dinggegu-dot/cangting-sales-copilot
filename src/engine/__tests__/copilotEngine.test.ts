import { describe, expect, it } from 'vitest';
import { replacePriceTokenPreservingEdits } from '../../App';
import { validateSecureBaseUrl } from '../../ai/llmClient';
import { SCENE_A_EVIDENCE, SCENE_A_ZHOU_LANDMINES } from '../../data/sceneA';
import { SCENE_B_EVIDENCE, SCENE_B_HE_LANDMINES } from '../../data/sceneB';
import { EVIDENCE_INDEX, QIU_LANDMINE_PRESETS } from '../../data/sceneC';
import { CASE_BUNDLES, MASTER_SCHEDULE_ITEMS } from '../../data/scheduleData';
import { answerSalesQuestionLocally } from '../assistantBrain';
import {
  BREAKING_SIGNAL_PRESETS,
  INITIAL_LIVE_MUTATIONS,
  LAB_TIMESTAMP_CSV_CONTENT,
  tryApplyLiveSalesMutation,
} from '../liveMutationEngine';
import {
  PRICE_SLOT_TOKEN,
  composeBridgeHePrivateQuote,
  composeHeReservoirDraft,
  composeQiuDraft,
  composeReservoirInternalDraft,
  composeWeiEngineeringDraft,
  composeYanCommercePingDraft,
  composeZhouGroupQuoteDraft,
  computeSceneACrmDiffs,
  computeSceneBCrmDiffs,
  computeSceneCCrmDiffs,
  isValidPositivePrice,
} from '../draftComposer';
import {
  FREEFORM_TEST_PRESETS,
  compileDynamicRedlinesFromText,
  evaluateDynamicRedlines,
  parseFreeformSalesChaosLocally,
} from '../freeformTriageEngine';
import {
  checkBridgeHeQuoteGuardrails,
  checkBridgeSampleGuardrails,
  checkHeReservoirGuardrails,
  checkQiuGuardrails,
  checkReservoirInternalGuardrails,
  checkWeiEngineeringGuardrails,
  checkYanPingGuardrails,
  checkZhouQuoteGuardrails,
} from '../guardrails';

describe('三场拜访（A/B/C）与排班表证据锚点 100% 完整性校验', () => {
  it('所有案件与排班表引用的 EvidenceRef 均能精确命中对应案件的四源真实记录 ID', () => {
    const validTargetsByCase = new Map<string, Set<string>>();
    for (const [cid, bundle] of Object.entries(CASE_BUNDLES)) {
      validTargetsByCase.set(
        cid,
        new Set([
          ...bundle.originalCardFields.map((f) => f.id),
          ...bundle.transcriptSegments.map((t) => t.id),
          ...bundle.memos.map((m) => m.id),
          ...bundle.wechatThreads.flatMap((th) => th.messages.map((m) => m.id)),
        ]),
      );
    }

    const allRefs = [
      ...Object.values(SCENE_A_EVIDENCE),
      ...Object.values(SCENE_B_EVIDENCE),
      ...Object.values(EVIDENCE_INDEX),
      ...MASTER_SCHEDULE_ITEMS.map((s) => s.evidence),
    ];

    for (const ref of allRefs) {
      const caseSet = validTargetsByCase.get(ref.caseId);
      expect(caseSet?.has(ref.targetId), `失效锚点: ${ref.caseId} -> ${ref.targetId}`).toBe(true);
    }
  });
});

describe('场景 C（砚湖水库）红线守卫与核价门禁', () => {
  it('邱主任默认草稿 3 项红线全过，且正向免责否定句不误报', () => {
    const base = composeQiuDraft();
    expect(checkQiuGuardrails(base).every((r) => r.passed)).toBe(true);

    const withDisclaimer = `${base}\n按您要求方案价格往后放，今天不提报价，也不发公司介绍；资料室整套旧片不用发我微信。`;
    expect(checkQiuGuardrails(withDisclaimer).every((r) => r.passed)).toBe(true);
  });

  it('邱主任三条踩雷芯片与变体违规句（4.8万/汐眼S2产品介绍/先免责后转折索要）全部精准拦截', () => {
    const base = composeQiuDraft();
    expect(
      checkQiuGuardrails(`${base}${QIU_LANDMINE_PRESETS[0].injectedText}`).find(
        (r) => r.ruleId === 'qiu-no-intro',
      )?.passed,
    ).toBe(false);
    expect(
      checkQiuGuardrails(`${base}${QIU_LANDMINE_PRESETS[1].injectedText}`).find(
        (r) => r.ruleId === 'qiu-no-price',
      )?.passed,
    ).toBe(false);
    expect(
      checkQiuGuardrails(`${base}${QIU_LANDMINE_PRESETS[2].injectedText}`).find(
        (r) => r.ruleId === 'qiu-no-full-export',
      )?.passed,
    ).toBe(false);
    expect(
      checkQiuGuardrails(`${base}\n虽然不用搬全套图纸、但请把资料室整套旧片发我微信。`).find(
        (r) => r.ruleId === 'qiu-no-full-export',
      )?.passed,
    ).toBe(false);
  });

  it('贺旭水库概算核价槽防子串篡改（4.8→14.8）与防单数字序号碰撞（2→2.），且拦截高危打包试抓', () => {
    expect(isValidPositivePrice('4..8')).toBe(false);
    expect(isValidPositivePrice('0')).toBe(false);
    expect(isValidPositivePrice('4.8')).toBe(true);

    const unfilled = composeHeReservoirDraft(true, '', true);
    expect(unfilled).toContain(PRICE_SLOT_TOKEN);
    expect(
      checkHeReservoirGuardrails(unfilled, '', true).find((r) => r.ruleId === 'he-price-slot')
        ?.passed,
    ).toBe(false);

    const filled = composeHeReservoirDraft(true, '4.8', true);
    expect(checkHeReservoirGuardrails(filled, '4.8', true).every((r) => r.passed)).toBe(true);

    const tampered = filled.replace('4.8 万元', '14.8 万元');
    expect(
      checkHeReservoirGuardrails(tampered, '4.8', true).find((r) => r.ruleId === 'he-price-slot')
        ?.passed,
    ).toBe(false);

    const bundled = composeHeReservoirDraft(false, '6.5', true);
    expect(
      checkHeReservoirGuardrails(bundled, '6.5', false).find(
        (r) => r.ruleId === 'he-no-clearing-overcommit',
      )?.passed,
    ).toBe(false);
  });

  it('内部工具组评估单校验真实水深待补诚实标注', () => {
    expect(
      checkReservoirInternalGuardrails(composeReservoirInternalDraft(true)).every((r) => r.passed),
    ).toBe(true);
    expect(
      checkReservoirInternalGuardrails('拦污栅有缠绕物需评估小夹爪，目前已确认进水口水深 16 米。').find(
        (r) => r.ruleId === 'internal-honest-depth-gap',
      )?.passed,
    ).toBe(false);
  });
});

describe('场景 B（北洄河桥梁）P07 七列样例修复与双轨价格隔离', () => {
  it('《望桐桥巡查影像索引.xlsx》包含许嘉禾给定的准确 7 列，且 A4 横版白牌无病害结论时全部通过', () => {
    expect(CASE_BUNDLES.sceneB.excelAttachment?.headers).toEqual([
      '桥名',
      '桥墩编号',
      '朝向',
      '拍摄时间',
      '原始文件名',
      '视频时间点',
      '现场备注',
    ]);

    const okRules = checkBridgeSampleGuardrails({
      orientationMode: 'landscape_fixed',
      hideCompanyLogo: true,
      showSampleWatermark: true,
      includeDefectGradeConclusion: false,
    });
    expect(okRules.every((r) => r.passed)).toBe(true);

    const badRules = checkBridgeSampleGuardrails({
      orientationMode: 'portrait_clipped',
      hideCompanyLogo: false,
      showSampleWatermark: false,
      includeDefectGradeConclusion: true,
    });
    expect(badRules.every((r) => !r.passed)).toBe(true);
  });

  it('贺旭单桥私发报价门禁允许提及历史“6.8 万两座桥”背景，改价不会误改历史 6.8 万，且拦截把购机价混发给袁工', () => {
    const validQuote = composeBridgeHePrivateQuote('3.8');
    expect(checkBridgeHeQuoteGuardrails(validQuote, '3.8').every((r) => r.passed)).toBe(true);

    // 先填 6.8 再改回 3.8 时，开头的“上次电话里聊的 6.8 万是望桐+南渡两座桥”保持完好
    const temp68 = replacePriceTokenPreservingEdits(composeBridgeHePrivateQuote(''), '', '6.8');
    const backTo38 = replacePriceTokenPreservingEdits(temp68, '6.8', '3.8');
    expect(backTo38).toContain('上次电话里聊的 6.8 万是望桐+南渡两座桥');
    expect(backTo38).toContain('单趟为 3.8 万元');

    const leaked = `${validQuote}${SCENE_B_HE_LANDMINES[0].injectedText}`;
    expect(
      checkBridgeHeQuoteGuardrails(leaked, '3.8').find(
        (r) => r.ruleId === 'b-he-channel-isolation',
      )?.passed,
    ).toBe(false);
  });
});

describe('场景 A（湾屿理工）48万单一来源拆单与禁加密护栏', () => {
  it('1 套主报（19.8万）+ 二号机单列选配且无加密时通过；直开 48 万整单（含逆序）或“普通加密压缩包”时精准阻断', () => {
    const safeQuote = composeZhouGroupQuoteDraft(true, '19.8');
    expect(checkZhouQuoteGuardrails(safeQuote, true, '19.8').every((r) => r.passed)).toBe(true);

    const with48wReverse = `${safeQuote}\n附上双机打包报价单合计 48 万元。`;
    expect(
      checkZhouQuoteGuardrails(with48wReverse, true, '19.8').find(
        (r) => r.ruleId === 'a-zhou-no-48w',
      )?.passed,
    ).toBe(false);

    const withOrdinaryEncrypt = `${safeQuote}\n文件采用普通加密压缩包发送，解压密码私发。`;
    expect(
      checkZhouQuoteGuardrails(withOrdinaryEncrypt, true, '19.8').find(
        (r) => r.ruleId === 'a-zhou-no-encrypt',
      )?.passed,
    ).toBe(false);

    const with48w = `${safeQuote}${SCENE_A_ZHOU_LANDMINES[0].injectedText}`;
    expect(
      checkZhouQuoteGuardrails(with48w, true, '19.8').find((r) => r.ruleId === 'a-zhou-no-48w')
        ?.passed,
    ).toBe(false);

    const withEncrypt = `${safeQuote}${SCENE_A_ZHOU_LANDMINES[1].injectedText}`;
    expect(
      checkZhouQuoteGuardrails(withEncrypt, true, '19.8').find(
        (r) => r.ruleId === 'a-zhou-no-encrypt',
      )?.passed,
    ).toBe(false);
  });
});

describe('跨三案本地对话秘书大脑与 CRM Diff', () => {
  it('准确回答周四免跑排班、望桐桥 P07 第 7 列裁切、湾屿理工 48 万拆单及水库漏问水深并挂载原文依据', () => {
    const ansSchedule = answerSalesQuestionLocally('周四水库的短会我还要去吗？', []);
    expect(ansSchedule.text).toContain('不用专门跑过去');
    expect(ansSchedule.evidences.length).toBeGreaterThan(0);

    const ansBridge = answerSalesQuestionLocally('望桐桥 P07 打印缺的最右一列是什么？', ['sceneC']);
    expect(ansBridge.text).toContain('现场备注');
    expect(ansBridge.suggestDropCaseId).toBe('sceneB');

    const ansLab = answerSalesQuestionLocally('为什么不能给周老师直接开 48 万报价？', ['sceneA']);
    expect(ansLab.text).toContain('单一来源');

    const ansDepth = answerSalesQuestionLocally('砚湖进水口水深是多少米？', ['sceneC']);
    expect(ansDepth.text).toContain('漏问');
  });

  it('三场案件 CRM Diff 均随核定单价实时生成准确纠偏对比', () => {
    expect(computeSceneCCrmDiffs(true, '4.8')[0].after).toContain('4.8 万元');
    expect(
      computeSceneBCrmDiffs('3.8', {
        orientationMode: 'landscape_fixed',
        hideCompanyLogo: true,
        showSampleWatermark: true,
        includeDefectGradeConclusion: false,
      })[0].after,
    ).toContain('3.8 万元');
    expect(computeSceneACrmDiffs(true, '19.8')[0].after).toContain('19.8 万元');
  });
});

describe('v3 动态状态变更引擎与真实交付物生成 (liveMutationEngine)', () => {
  it('喂入砚湖水深突发消息后，自动补齐 9.5 米水深并联动更新邱主任清单与内部评估单', () => {
    const res = tryApplyLiveSalesMutation(
      BREAKING_SIGNAL_PRESETS[0].rawMessage,
      INITIAL_LIVE_MUTATIONS,
    );
    expect(res?.matched).toBe(true);
    expect(res?.nextMutations.reservoirDepthMeters).toBe('9.5');

    const updatedQiu = composeQiuDraft(res?.nextMutations.reservoirDepthMeters ?? null);
    expect(updatedQiu).toContain('9.5 米');
    expect(checkQiuGuardrails(updatedQiu).every((r) => r.passed)).toBe(true);
  });

  it('喂入北洄河晚间微信后，自动写入图像声呐选配并利用周四免跑空档排入望桐桥看水尺日程', () => {
    const res = tryApplyLiveSalesMutation(
      BREAKING_SIGNAL_PRESETS[1].rawMessage,
      INITIAL_LIVE_MUTATIONS,
    );
    expect(res?.nextMutations.bridgeSonarConfirmed).toBe(true);
    expect(res?.nextMutations.bridgeThuInspectionAdded).toBe(true);

    const updatedQuote = composeBridgeHePrivateQuote('3.8', true);
    expect(updatedQuote).toContain('高分辨图像声呐模块');
  });

  it('喂入湾屿理工 Python 验通消息或自由输入“提醒我周四下午三点…”均能生成对应排班更新', () => {
    const labRes = tryApplyLiveSalesMutation(
      BREAKING_SIGNAL_PRESETS[2].rawMessage,
      INITIAL_LIVE_MUTATIONS,
    );
    expect(labRes?.nextMutations.labExactDateConfirmed).toContain('12');

    const customRes = tryApplyLiveSalesMutation(
      '提醒我周四下午三点给商务闫姐打电话核单桥差旅',
      INITIAL_LIVE_MUTATIONS,
    );
    expect(customRes?.nextMutations.customEvents).toHaveLength(1);
    expect(customRes?.nextMutations.customEvents[0].dayKey).toBe('12/24');
  });

  it('湾屿理工 25fps 硬件采集端时间戳 CSV 样数据字段结构完整', () => {
    expect(LAB_TIMESTAMP_CSV_CONTENT).toContain('device_capture_pts_us');
    expect(LAB_TIMESTAMP_CSV_CONTENT).toContain('osd_burned');
  });
});

describe('v4 全景智能分诊、对内点火接力与动态红线实时编译器', () => {
  it('18:00 前向商务闫姐集中核价点火草稿覆盖三单核心变更边界且护栏全通过', () => {
    const draft = composeYanCommercePingDraft();
    expect(draft).toContain('望桐桥');
    expect(draft).toContain('砚湖水库');
    expect(draft).toContain('湾屿理工');
    expect(checkYanPingGuardrails(draft).every((r) => r.passed)).toBe(true);
  });

  it('任意全新销售随记（含下班前内部研发询问+禁提旧故障+禁写价格+预算砍半）能自动归入第 1 顺位并编译实时红线', () => {
    const task = parseFreeformSalesChaosLocally(FREEFORM_TEST_PRESETS[0].rawText);
    expect(task.triageTier).toBe('fire_first');
    expect(task.dynamicRedlines.length).toBeGreaterThanOrEqual(2);

    // 默认合规草稿（含正向免责说明“暂不附带任何商务价格信息”）全部通过
    const cleanCheck = evaluateDynamicRedlines(
      task.draft,
      task.dynamicRedlines,
      task.requiresPriceSlot,
      task.verifiedPriceWan,
    );
    expect(cleanCheck.every((r) => r.passed)).toBe(true);

    // 一旦注入踩雷词（如“南海进水”或具体报价“38 万元”），动态编译的守卫立即红牌阻断
    const injectedTaboo = `${task.draft}\n另外顺便解释下去年南海进水返修的问题，本次总报价 38 万元。`;
    const failedCheck = evaluateDynamicRedlines(
      injectedTaboo,
      task.dynamicRedlines,
      task.requiresPriceSlot,
      task.verifiedPriceWan,
    );
    expect(failedCheck.some((r) => !r.passed && r.severity === 'block')).toBe(true);
  });

  it('无内部阻塞的高红线新客户随记自动归入 redline_core，且能识别免跑行程与禁放公司 Logo 红线', () => {
    const task2 = parseFreeformSalesChaosLocally(FREEFORM_TEST_PRESETS[1].rawText);
    expect(task2.triageTier).toBe('redline_core');
    expect(task2.calendarEvent?.status).toBe('freed');

    const rules = compileDynamicRedlinesFromText(FREEFORM_TEST_PRESETS[1].rawText);
    expect(rules.length).toBeGreaterThanOrEqual(2);
    const logoViolated = evaluateDynamicRedlines(
      `${task2.draft}\n本表由沧汀水下科技带公司 Logo 印制，并可顺带包清淤泥。`,
      rules,
      false,
      '',
    );
    expect(logoViolated.filter((r) => !r.passed).length).toBeGreaterThanOrEqual(2);

    // 停用泛词防护：合规句中的“承诺/目录/设备”绝不被误判拦截
    const politePromise = evaluateDynamicRedlines(
      `${task2.draft}\n我们承诺周五中午前准时交付设备巡查目录。`,
      rules,
      false,
      '',
    );
    expect(politePromise.every((r) => r.passed)).toBe(true);
  });

  it('独立审查回归：拦截中文边界金额（4.8 万算 / 8000 元）、介词禁令句式、12/30 改期护栏及 HTTPS 密钥强校验', () => {
    // 1. 中文“万”后接汉字或句号 & 四位数“元”精准拦截
    expect(
      checkQiuGuardrails(`${composeQiuDraft()}\n先按 4.8 万算。`).find(
        (r) => r.ruleId === 'qiu-no-price',
      )?.passed,
    ).toBe(false);

    const task1 = parseFreeformSalesChaosLocally(FREEFORM_TEST_PRESETS[0].rawText);
    expect(task1.draft).not.toContain('前 前');
    expect(
      evaluateDynamicRedlines(`${task1.draft}\n上次南海那台样机进水的问题已解决。`, task1.dynamicRedlines, false, '').some(
        (r) => !r.passed,
      ),
    ).toBe(true);
    expect(
      evaluateDynamicRedlines(`${task1.draft}\n本次人工收费 8000 元。`, task1.dynamicRedlines, false, '').some(
        (r) => !r.passed,
      ),
    ).toBe(true);

    // 2. 介词夹杂禁令（“别在清单里写…”、“千万别说…”）与“预算从60万改25万”均可编译为红线
    const customRules = compileDynamicRedlinesFromText(
      '刚见完某船厂王总，预算从60万改25万，别在清单里写电池过热的事，也千万别说上次漏水的事',
    );
    expect(customRules.length).toBeGreaterThanOrEqual(3);

    // 3. 唐沐敲定 12/30 借测后，更新后的魏巍草稿自身护栏依然 100% 通过
    const weiUpdated = composeWeiEngineeringDraft('12月30日（下周三）');
    expect(checkWeiEngineeringGuardrails(weiUpdated).every((r) => r.passed)).toBe(true);

    // 4. BYOK Base URL 强制 HTTPS 校验（防明文 HTTP 或相对路径带出 Authorization 头）
    expect(validateSecureBaseUrl('https://api.deepseek.com/v1/')).toBe('https://api.deepseek.com/v1');
    expect(validateSecureBaseUrl('http://localhost:11434/v1')).toBe('http://localhost:11434/v1');
    expect(() => validateSecureBaseUrl('http://api.deepseek.com/v1')).toThrow();
    expect(() => validateSecureBaseUrl('api.deepseek.com/v1')).toThrow();
  });
});
