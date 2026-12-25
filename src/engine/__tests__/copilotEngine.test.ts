import { describe, expect, it } from 'vitest';
import {
  EVIDENCE_INDEX,
  ORIGINAL_PROJECT_CARD,
  QIU_LANDMINE_PRESETS,
  RECONCILIATION_INSIGHTS,
  SALES_MEMOS,
  TRANSCRIPT_SEGMENTS,
  WECHAT_THREADS,
} from '../../data/sceneC';
import type { DecisionState } from '../../types/copilot';
import {
  PRICE_SLOT_TOKEN,
  composeHeDraft,
  composeInternalDraft,
  composeQiuDraft,
  computeCrmDiffs,
  isValidPositivePrice,
} from '../draftComposer';
import {
  checkHeGuardrails,
  checkInternalGuardrails,
  checkQiuGuardrails,
} from '../guardrails';

const SAFE_DECISIONS: DecisionState = {
  scopeStrategy: 'split_and_hold_clearing',
  crmAmountStrategy: 'deflate_to_pending',
  crossProjectStrategy: 'split_to_ct26110',
  decisionsConfirmed: true,
};

describe('证据锚点完整性校验', () => {
  it('所有 EVIDENCE_INDEX 条目均能在四份原始材料中找到真实 DOM 目标 ID，且无悬空死锚点', () => {
    const validIds = new Set<string>([
      ...ORIGINAL_PROJECT_CARD.map((c) => c.id),
      ...TRANSCRIPT_SEGMENTS.map((t) => t.id),
      ...SALES_MEMOS.map((m) => m.id),
      ...WECHAT_THREADS.flatMap((th) => th.messages.map((m) => m.id)),
    ]);

    const referencedIds = new Set<string>(
      RECONCILIATION_INSIGHTS.flatMap((i) => i.evidences.map((e) => e.id)),
    );

    for (const ev of Object.values(EVIDENCE_INDEX)) {
      expect(validIds.has(ev.targetId), `缺失目标锚点: ${ev.targetId}`).toBe(true);
      expect(referencedIds.has(ev.id), `未被洞察卡挂载的悬空锚点: ${ev.id}`).toBe(true);
    }
  });
});

describe('业主邱主任禁忌红线守卫 (checkQiuGuardrails)', () => {
  it('默认合规草稿通过全部 3 条红线（且正向免责声明不被误判）', () => {
    const draft = composeQiuDraft();
    const results = checkQiuGuardrails(draft);
    expect(results).toHaveLength(3);
    expect(results.every((r) => r.passed)).toBe(true);
  });

  it('销售自证合规的否定表述（如“不发公司介绍、方案价格往后放、整套片子不用发我”）不会触发误报', () => {
    const draft = `${composeQiuDraft()}\n按您要求方案价格往后放，今天不提报价，也不发公司介绍；资料室整套旧片不用发我微信。先把我司到场人员简单说明如下。`;
    const results = checkQiuGuardrails(draft);
    expect(results.every((r) => r.passed)).toBe(true);
  });

  it('注入三条试测踩雷预设后，分别精准触发对应阻断红线且提示语无错别字', () => {
    const base = composeQiuDraft();

    const withIntro = `${base}${QIU_LANDMINE_PRESETS[0].injectedText}`;
    const resIntro = checkQiuGuardrails(withIntro);
    expect(resIntro.find((r) => r.ruleId === 'qiu-no-intro')?.passed).toBe(false);

    const withPrice = `${base}${QIU_LANDMINE_PRESETS[1].injectedText}`;
    const resPrice = checkQiuGuardrails(withPrice);
    const priceRule = resPrice.find((r) => r.ruleId === 'qiu-no-price');
    expect(priceRule?.passed).toBe(false);
    expect(priceRule?.rationale).toContain('违背业主嘱咐');

    const withArchive = `${base}${QIU_LANDMINE_PRESETS[2].injectedText}`;
    const resArchive = checkQiuGuardrails(withArchive);
    expect(resArchive.find((r) => r.ruleId === 'qiu-no-full-export')?.passed).toBe(false);
  });

  it('拦截常见变体踩雷句（不带“元”字的“4.8 万”/中文“五万”/“48000 元”/“汐眼 S2 产品介绍”/先免责后转折索要）', () => {
    const base = composeQiuDraft();

    expect(
      checkQiuGuardrails(`${base}\n大坝检查大概 4.8 万左右。`).find((r) => r.ruleId === 'qiu-no-price')
        ?.passed,
    ).toBe(false);
    expect(
      checkQiuGuardrails(`${base}\n预计五万块，或者 48000 元。`).find((r) => r.ruleId === 'qiu-no-price')
        ?.passed,
    ).toBe(false);
    expect(
      checkQiuGuardrails(`${base}\n另外附上汐眼 S2 产品介绍和案例 PPT。`).find(
        (r) => r.ruleId === 'qiu-no-intro',
      )?.passed,
    ).toBe(false);
    expect(
      checkQiuGuardrails(`${base}\n虽然不用搬全套图纸、但请把资料室整套旧片发我微信。`).find(
        (r) => r.ruleId === 'qiu-no-full-export',
      )?.passed,
    ).toBe(false);
  });
});

describe('代理贺旭职责门禁与工程越界风控 (checkHeGuardrails)', () => {
  it('校验合法正数金额工具函数 isValidPositivePrice', () => {
    expect(isValidPositivePrice('')).toBe(false);
    expect(isValidPositivePrice('0')).toBe(false);
    expect(isValidPositivePrice('4..8')).toBe(false);
    expect(isValidPositivePrice('.5')).toBe(false);
    expect(isValidPositivePrice('4.888')).toBe(false);
    expect(isValidPositivePrice('4.8')).toBe(true);
    expect(isValidPositivePrice('2')).toBe(true);
  });

  it('未填入商务核价槽时锁止发送；填入 4.8 万后全部红线通过', () => {
    const unfilledDraft = composeHeDraft(SAFE_DECISIONS, '');
    expect(unfilledDraft).toContain(PRICE_SLOT_TOKEN);
    const unfilledCheck = checkHeGuardrails(unfilledDraft, '', SAFE_DECISIONS);
    expect(unfilledCheck.find((r) => r.ruleId === 'he-price-slot')?.passed).toBe(false);

    const filledDraft = composeHeDraft(SAFE_DECISIONS, '4.8');
    const filledCheck = checkHeGuardrails(filledDraft, '4.8', SAFE_DECISIONS);
    expect(filledCheck.every((r) => r.passed)).toBe(true);
  });

  it('防御子串绕过漏洞：核价槽填 4.8 但正文篡改为 14.8 万元，或核价槽填 2 但正文删掉 2 万元（仅剩序号 2. / S2）均被锁止', () => {
    const tampered148 = composeHeDraft(SAFE_DECISIONS, '4.8').replace('4.8 万元', '14.8 万元');
    expect(
      checkHeGuardrails(tampered148, '4.8', SAFE_DECISIONS).find((r) => r.ruleId === 'he-price-slot')
        ?.passed,
    ).toBe(false);

    const tamperedSingleDigit = composeHeDraft(SAFE_DECISIONS, '2').replace('2 万元', '待议');
    expect(
      checkHeGuardrails(tamperedSingleDigit, '2', SAFE_DECISIONS).find(
        (r) => r.ruleId === 'he-price-slot',
      )?.passed,
    ).toBe(false);
  });

  it('防御额外私自报价：保留核定 4.8 万的同时又在正文私自编造“清杂再加 3.5 万”，触发核价口径异常锁止', () => {
    const extraPriceDraft = `${composeHeDraft(SAFE_DECISIONS, '4.8')}\n清杂预计再加 3.5 万元。`;
    const check = checkHeGuardrails(extraPriceDraft, '4.8', SAFE_DECISIONS);
    expect(check.find((r) => r.ruleId === 'he-price-slot')?.passed).toBe(false);
  });

  it('当 Step 2 切换为“合并打包试抓”策略或正文越界承诺“肯定能清干净”时触发阻断；否定说明“没法保证清干净”不误报', () => {
    const riskyDecisions: DecisionState = {
      ...SAFE_DECISIONS,
      scopeStrategy: 'bundle_tentative',
    };
    const draft = composeHeDraft(riskyDecisions, '6.5');
    const check = checkHeGuardrails(draft, '6.5', riskyDecisions);
    expect(check.find((r) => r.ruleId === 'he-no-clearing-overcommit')?.passed).toBe(false);

    const safeDisclaimer = `${composeHeDraft(SAFE_DECISIONS, '4.8')}\n小爪子太小，研发评估前我们确实没法保证清干净。`;
    expect(
      checkHeGuardrails(safeDisclaimer, '4.8', SAFE_DECISIONS).find(
        (r) => r.ruleId === 'he-no-clearing-overcommit',
      )?.passed,
    ).toBe(true);

    const overcommitText = `${composeHeDraft(SAFE_DECISIONS, '4.8')}\n放心，清杂我们顺带包清理，肯定能清干净！`;
    expect(
      checkHeGuardrails(overcommitText, '4.8', SAFE_DECISIONS).find(
        (r) => r.ruleId === 'he-no-clearing-overcommit',
      )?.passed,
    ).toBe(false);
  });
});

describe('内部工具评估单与 CRM 字段级 Diff 联动', () => {
  it('内部评估草稿包含真实水深待补与拦污栅夹爪边界校验；若伪造“进水口水深 16 米”则触发诚实度告警', () => {
    const internal = composeInternalDraft(SAFE_DECISIONS);
    const results = checkInternalGuardrails(internal);
    expect(results.every((r) => r.passed)).toBe(true);

    const fakeDepthDraft =
      '拦污栅处有一团缠绕物，需要评估机械爪风险。目前已确认进水口水深 16 米。';
    const fakeResults = checkInternalGuardrails(fakeDepthDraft);
    expect(
      fakeResults.find((r) => r.ruleId === 'internal-honest-depth-gap')?.passed,
    ).toBe(false);
  });

  it('CRM 更新对比忽略非法金额输入（如 0 或 4..8），仅在合法核定价与策略变化时联动', () => {
    const diffsInvalid = computeCrmDiffs(SAFE_DECISIONS, '0');
    expect(diffsInvalid.find((d) => d.field === '预估金额')?.after).toContain('待商务核定');

    const diffsSplit = computeCrmDiffs(SAFE_DECISIONS, '4.8');
    const amountField = diffsSplit.find((d) => d.field === '预估金额');
    const crossField = diffsSplit.find((d) => d.field === '跨项目关联工单');
    expect(amountField?.after).toContain('4.8 万元');
    expect(crossField?.after).toContain('CT-26110');
  });
});
