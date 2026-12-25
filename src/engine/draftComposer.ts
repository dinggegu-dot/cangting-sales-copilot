import { EVIDENCE_INDEX, SCENE_META } from '../data/sceneC';
import type { CrmFieldDiff, DecisionState } from '../types/copilot';

export const PRICE_SLOT_TOKEN = '【待填入商务核定金额】';

export function isValidPositivePrice(val: string): boolean {
  const clean = val.trim();
  if (!/^(?:[1-9]\d*|0)(?:\.\d{1,2})?$/.test(clean)) return false;
  const num = Number(clean);
  return Number.isFinite(num) && num > 0;
}

export function composeQiuDraft(): string {
  return `邱主任您好，按您嘱咐，周四你们内部交接班碰头我就不去打扰了。先把需贵中心协助确认的资料和现场配合人员清单发您，方便您会前分给同事：

1. 迎水面接缝复查 · 资料室现场核对项（我们进场时在资料室当面核对即可，无需外发整套旧片，也不用搬全套图纸）：
   - 上次迎水面大坝接缝水下检查对应的年份，以及吕师傅重点关注的几处接缝点位记录（想确认旧片上是否有桩号、高程或位置标记，确保本次同点位前后对比能一一对应）；
   - 仅需迎水面对应坝段接缝处的局部位置示意图 1～2 张。

2. 进水口拦污栅缠绕物 · 先期工况摸底：
   - 周二下午现场我把数字问混了，还没记准拦污栅那团缠绕物所在位置的实际水深，麻烦运行班同事帮忙核实一下大概水深及平时无吸流的停机观察窗口；
   - 如果吕师傅平板里方便让小方截 1～2 张去掉文字的水面/露出旧绳局部图，可先发我供工具同事做个初步判断。

3. 预计进场时需配合到场人员（元旦节后具体时间听您安排）：
   - 资料室负责开门调阅的同事 1 位；
   - 运行班吕师傅（或熟悉上次接缝点位及拦污栅现场情况的值班同事 1 位）。

您看这份清单还有需要补充的吗？`;
}

export function composeHeDraft(decisions: DecisionState, verifiedPriceWan: string): string {
  const cleanPrice = verifiedPriceWan.trim();
  const priceText = isValidPositivePrice(cleanPrice) ? `${cleanPrice} 万元` : PRICE_SLOT_TOKEN;

  const scopeBlock =
    decisions.scopeStrategy === 'split_and_hold_clearing'
      ? `1. 【大坝迎水面接缝定点对比检查】（计划内确定项）：
   采用「汐眼 S2」标准观察包（主机+控制端+照明与可见光相机录像拍照），按吕师傅要求的往年同点位逐处复拍比对并交付位置索引记录，单趟现场检查服务参考概算约 ${priceText}（含设备与工程人员单次排期出勤，元旦后定下具体天数可再微调）。

2. 【进水口拦污栅外侧杂物清理】（本次暂空不报）：
   按您微信说的这项先空着。周二下午现场核实那团东西打在水下拦污栅外头、体积像一床被子一样且露着旧绳（网还是袋子未明），真实水深现场也还没拿到；我们 S2 选配的小机械爪平时只夹轻小物件，工具研发没评估前不敢贸然写“保证清干净”或硬估清理费。建议第一步先借水下检查顺带抵近看清是什么、扯到哪，再定后续用什么工具或人工配合。`
      : `1. 【大坝迎水面接缝检查 + 进水口拦污栅顺带试抓打包】（高风险暂估口径）：
   拟将迎水面接缝复查与进水口缠绕物顺带试抓合并估算，打包参考总价约 ${priceText}，现场尽量尝试用选配机械爪保证清干净。（⚠️ 待复核：目前尚缺真实水深且研发未确认夹爪承受力）`;

  const frameworkBlock = `3. 【结算框架核对】：
   周二现场电话里邱主任专门提到，咱们之前那个框架属于维修口，这次查坝走哪项资金还不一定。方便把你们维修框架里具体能覆盖的服务名目清单发我看看吗？咱们先把口径对准，免得后面走账卡住。`;

  const bridgeTail =
    decisions.crossProjectStrategy === 'split_to_ct26110'
      ? `\n\n另外，望桐桥 7 号墩巡查表打印缺最右边一列的问题，我已经单独转到北洄河桥梁项目（${SCENE_META.relatedBridgeProjectId}）那边处理了，调好版式后单独发您 PDF，不跟砚湖水库的材料混在一起。`
      : `\n\n（备忘：望桐桥 7 号墩巡查表最右列打印裁切问题待一并调好重发 PDF。）`;

  return `贺工，周五中午前先把砚湖水库这边梳理后的概算口径发您对一下：\n\n${scopeBlock}\n\n${frameworkBlock}${bridgeTail}`;
}

export function composeInternalDraft(decisions: DecisionState): string {
  const strategyNote =
    decisions.scopeStrategy === 'split_and_hold_clearing'
      ? '对外报价已将“拦污栅清杂”拆出留空，绝不前置承诺包清，待贵组评估与水深补齐后再定第二阶段方案。'
      : '⚠️ 当前销售端正评估代理提出的打包意向，急需贵组明确给出机械爪能力红线以防售前越界承诺。';

  return `【研发与工具评估申请 · ${SCENE_META.projectId} 砚湖水库进水口工况】
发起人：林可 ｜ 关联机型：汐眼 S2（带缆观察级）+ 选配小型机械爪

一、现场已核实工况
- 位置与形态：水库进水口水下拦污栅外侧附着一团大型不明缠绕物，水库运行班（吕师傅）描述体积“像一床被子一样”，可见露出的旧绳子，但是否为渔网或编织袋尚未探明（并非此前代理误传的水面水草）。
- 现场演示反馈：现场播放了水池夹剪过矿泉水瓶的选配小爪视频，运行班直观反馈“爪爪好小”；代理提及曾在展会上见过抓砖演示。
- 当前对外口径：${strategyNote}

二、需工具研发组评估事项
1. 以 S2 现有推进力与选配小爪夹持力，靠近拦污栅处理此类含旧绳大体积缠绕物，是否存在挂死拦污栅或缠绕脐带缆的高危风险？
2. 若第一阶段仅执行“水下抵近观察拍清材质与扯挂范围（严禁触碰拉拽）”，需水库配合满足哪些安全边界（如最小安全视距、机组停机断流要求）？

三、销售端待补齐参数清单（已列入周三发水库清单追问）
- [待补] 进水口拦污栅缠绕位置真实水深（现场口误将 16 万报价与水深混淆，未拿到实数）
- [待补] 运行班平板内去字脱敏后的局部照片 & 进水口无吸流停机窗口`;
}

export function computeCrmDiffs(decisions: DecisionState, verifiedPriceWan: string): CrmFieldDiff[] {
  const cleanPrice = verifiedPriceWan.trim();
  const hasValidPrice = isValidPositivePrice(cleanPrice);

  return [
    {
      field: '项目范围定义',
      before: '砚湖大坝水下检查及进水口杂物清理（拟一次打包做完）',
      after:
        decisions.scopeStrategy === 'split_and_hold_clearing'
          ? '【一期确定】大坝迎水面接缝同点位复查；【二期待定】进水口拦污栅缠绕物先探查定性（暂不承诺包清）'
          : '大坝迎水面接缝复查 + 进水口杂物尝试打包（⚠️ 含高危工程越界预警）',
      changeType: 'corrected',
      reason: '业主邱主任现场明确“检查是检查，清是清”，且拒绝在看清缠绕物前接受“保证清干净”表述。',
      evidence: EVIDENCE_INDEX.tr0242,
    },
    {
      field: '预估金额',
      before: '16 万元（贺工口头估算）',
      after:
        decisions.crmAmountStrategy === 'deflate_to_pending'
          ? hasValidPrice
            ? `${cleanPrice} 万元（${
                decisions.scopeStrategy === 'split_and_hold_clearing'
                  ? '仅一期迎水面坝检核定概算；清杂项暂空待摸排后另估'
                  : '⚠️ 高风险合并打包暂估'
              }）`
            : '待商务核定（已挤出 16 万虚高泡沫，仅按一期单次坝检核价）'
          : '16 万元（⚠️ 保留原值但标记严重失真：业主从未听闻 16 万）',
      changeType: 'corrected',
      reason: '邱主任直言“我都没听过十六万”，原 16 万系代理贺旭单方打包臆测，继续挂账会误导销售预测。',
      evidence: EVIDENCE_INDEX.tr0143,
    },
    {
      field: '签约与结算路径',
      before: '走沅砺工程与水库既有维修框架，按次结算',
      after: '结算路径待核实（维修框架属维修口，查坝走哪项资金未定；待贺旭提供维修框架适用清单）',
      changeType: 'corrected',
      reason: '邱主任当场打断贺旭：维修框架未必适用查坝，且未口头承诺由沅砺直接承接。',
      evidence: EVIDENCE_INDEX.tr0425,
    },
    {
      field: '关键工况缺口与风控',
      before: '带机械爪抓东西视频，探讨一次做完',
      after: '拦污栅下缠绕物体积如被子（旧绳/网或袋未知）、真实水深漏问待补；S2 小夹爪禁贸然承诺清障',
      changeType: 'added',
      reason: '现场口误漏问水深，且一线运行人员指出小爪尺寸与被子大缠绕物严重不匹配。',
      evidence: EVIDENCE_INDEX.tr0051,
    },
    {
      field: '客户沟通禁忌与节奏',
      before: '未记录明确禁忌',
      after: '① 周三下午发资料/人员清单（周四短会免到场，预计元旦后作业）；② 禁发公司介绍；③ 禁早提价格；④ 资料室旧片仅限现场看禁外发',
      changeType: 'added',
      reason: '综合录音 02:42/05:37 及傍晚 17:09-17:18 邱主任微信指令沉淀防踩雷档案。',
      evidence: EVIDENCE_INDEX.wxQiu4,
    },
    {
      field: '跨项目关联工单',
      before: '无跨项目隔离记录',
      after:
        decisions.crossProjectStrategy === 'split_to_ct26110'
          ? '已剥离贺旭串台事项 → 转入 CT-26110（望桐桥 7 号墩巡查表打印缺最右列调版重发 PDF）'
          : '当前会话内附带备忘：望桐桥 7 号墩表调 PDF（未剥离归档）',
      changeType: 'added',
      reason: '代理在电话与微信中混入北洄河桥梁项目修改诉求，独立分流防止两项目文档串台。',
      evidence: EVIDENCE_INDEX.wxHe3,
    },
  ];
}
