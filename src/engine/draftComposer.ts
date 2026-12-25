import { SCENE_A_EVIDENCE } from '../data/sceneA';
import { SCENE_B_EVIDENCE } from '../data/sceneB';
import { EVIDENCE_INDEX, SCENE_META } from '../data/sceneC';
import type { BridgeSampleConfig, CrmDiffItem } from '../types/copilot';

export const PRICE_SLOT_TOKEN = '【待填入商务核定金额】';

export function isValidPositivePrice(val: string): boolean {
  const clean = val.trim();
  if (!/^(?:[1-9]\d*|0)(?:\.\d{1,2})?$/.test(clean)) return false;
  const num = Number(clean);
  return Number.isFinite(num) && num > 0;
}

/* ========================= 内部前置点火：向商务闫姐集中核价 ========================= */

export function composeYanCommercePingDraft(): string {
  return `闫姐，趁您 18:00 下班前跟您紧急核 3 个刚跑完现场的项目底价（这三单现场范围跟原项目卡都有大变化，核准后我才能回渠道和老师）：

1. 【CT-26110 北洄河桥梁 · 报渠道沅砺贺工】：原电话粗估 6.8 万是望桐+南渡两座桥不含差旅；现场业主袁工明确南渡桥未列计划，只跑「望桐桥 1 座」（含外地往返差旅、单次水下观察及点位视频秒级索引），咱们给沅砺单趟底价按多少报？
2. 【CT-26114 砚湖水库 · 周五中午前回沅砺贺工】：原卡 16 万业主根本不认，且拦污栅清杂风险高我已拆出留空；仅做「一期大坝迎水面接缝单次同点位复查」按多少报概算合适？
3. 【CT-26107 湾屿理工 · 发周岚老师课题组群】：48 万是实验室买外部相机+隔振台的总经费，不能开整单触发学校单一来源审计；拆成「1 套汐眼 S2 科研标准包（含 Python 二次开发接口清单）主报 + 二号机单列选配」，高校科研单套核定价按多少报？`;
}

/* ========================= 场景 C：砚湖水库 ========================= */

export function composeQiuDraft(knownDepthMeters: string | null = null): string {
  const depthSection = knownDepthMeters
    ? `2. 进水口拦污栅缠绕物 · 工况确认：
   - 刚已收到运行班核实的拦污栅处水深（约 ${knownDepthMeters} 米）及平板去字局部图，麻烦届时再帮忙确认一下平时无吸流的机组停机观察窗口时间。`
    : `2. 进水口拦污栅缠绕物 · 先期工况摸底：
   - 周二下午现场我把数字问混了，还没记准拦污栅缠绕物位置的实际水深，麻烦运行班帮忙核实一下大概水深及无吸流的停机观察窗口；
   - 若吕师傅平板里方便让小方截 1～2 张去掉文字的露出旧绳局部图，可先发我供工具组初步预判。`;

  return `邱主任您好，按您嘱咐，周四你们内部交接班碰头我就不去打扰了。先把需贵中心协助确认的资料和现场配合人员清单发您，方便您会前分给同事：

1. 迎水面接缝复查 · 资料室现场核对项（进场时在资料室当面核对即可，无需外发整套旧片，也不用搬全套图纸）：
   - 上次迎水面大坝接缝水下检查对应的年份，以及吕师傅重点关注的几处接缝点位记录（确认旧片是否有桩号或位置标记，确保同点位前后对比一一对应）；
   - 迎水面对应坝段接缝处的局部位置示意图 1～2 张。

${depthSection}

3. 预计进场时需配合人员（元旦节后具体时间听您安排）：
   - 资料室负责开门调阅的同事 1 位；运行班吕师傅或熟悉点位的值班同事 1 位。`;
}

export function composeHeReservoirDraft(
  splitClearing: boolean,
  verifiedPriceWan: string,
  bridgePdfFixed: boolean,
  knownDepthMeters: string | null = null,
): string {
  const cleanPrice = verifiedPriceWan.trim();
  const priceText = isValidPositivePrice(cleanPrice) ? `${cleanPrice} 万元` : PRICE_SLOT_TOKEN;
  const depthClause = knownDepthMeters
    ? `虽刚补齐水深约 ${knownDepthMeters} 米，但缠绕材质未明`
    : '真实水深也还没拿到';

  const scopeBlock = splitClearing
    ? `1. 【大坝迎水面接缝定点对比检查】（计划内确定项）：
   采用「汐眼 S2」标准观察包，按吕师傅要求的往年同点位逐处复拍比对并交付索引记录，单趟现场检查概算约 ${priceText}（含设备与工程人员单次出勤，元旦后定下排期可微调）。

2. 【进水口拦污栅外侧杂物清理】（本次暂空不报）：
   按您微信说的这项先空着。周二下午现场核实那团缠绕物打在水下拦污栅外头、体积像一床被子且露着旧绳（网或袋未明），${depthClause}；S2 选配小机械爪研发评估前不敢贸然写“保证清干净”或乱估清理费，建议先借水下检查抵近拍清材质和扯挂范围再定。`
    : `1. 【大坝迎水面接缝检查 + 进水口拦污栅顺带试抓打包】（高风险暂估口径）：
   拟将迎水面接缝复查与进水口缠绕物试抓合并估算，打包总价约 ${priceText}，现场尝试用选配机械爪保证清干净。`;

  const tail = bridgePdfFixed
    ? `\n\n另外，望桐桥 P07 巡查表打印缺最右列「现场备注」的问题，我已调成 A4 横版防裁切 PDF，在北洄河项目那边单独发您。`
    : `\n\n另外，望桐桥 P07 巡查表打印缺最右列「现场备注」的问题我已记进北洄河项目，调好 A4 横版后单独发您 PDF。`;

  return `贺工，周五中午前先把砚湖水库梳理后的概算口径发您对一下：\n\n${scopeBlock}\n\n3. 【结算框架核对】：\n   周二现场电话里邱主任提到咱们那份框架属维修口，查坝走哪项资金还不一定。方便把维修框架里具体能覆盖的服务清单发我核对一下名目吗？${tail}`;
}

export function composeReservoirInternalDraft(
  splitClearing: boolean,
  knownDepthMeters: string | null = null,
): string {
  const depthLine = knownDepthMeters
    ? `- 已补齐水深参数：运行班最新反馈拦污栅缠绕位置实际水深约 ${knownDepthMeters} 米（平板去字局部照已获），待确认进水口无吸流停机窗口；预计现场作业排期在元旦过完节后。`
    : `- 待补齐参数：进水口真实水深（现场口误未拿到实数，已列入周三清单追问）+ 平板去字局部图；预计现场作业排期在元旦过完节后。`;

  return `【研发工具评估 & 节后预排班 · ${SCENE_META.projectId} 砚湖水库】
- 现场实况：水库进水口水下拦污栅外侧附着大型不明缠绕物，运行班吕师傅描述体积“像一床被子一样”，露出旧绳但渔网/编织袋未明；现场看夹水瓶视频反馈 S2 小夹爪“好小”。
- 当前对外口径：${splitClearing ? '已将清杂拆出留空拒保，待贵组评估边界' : '⚠️ 代理倾向打包试抓，急需贵组明确机械爪红线'}。
- 请工具组评估：① S2 选配小爪靠近拦污栅是否有挂死或缠绕脐带缆高危风险？② 若一期仅做“不触碰抵近观察”，最小安全视距与断流要求是什么？
${depthLine}`;
}

export function computeSceneCCrmDiffs(
  splitClearing: boolean,
  verifiedPriceWan: string,
  knownDepthMeters: string | null = null,
): CrmDiffItem[] {
  const validPrice = isValidPositivePrice(verifiedPriceWan);
  return [
    {
      field: '预估金额',
      before: '16 万元（贺工口头估算）',
      after: validPrice
        ? `${verifiedPriceWan.trim()} 万元（仅一期迎水面坝检核定价；清杂暂空待摸排）`
        : '待商务核定（已挤出 16 万泡沫，仅按一期单次坝检核价）',
      tag: '纠偏',
      evidence: EVIDENCE_INDEX.tr0143,
    },
    {
      field: '范围与水深工况',
      before: '坝面检查 + 进水口清杂拟一次做完，走维修框架',
      after: splitClearing
        ? `一期迎水面接缝复查；二期拦污栅清杂暂空拒保（${
            knownDepthMeters ? `已补齐水深约 ${knownDepthMeters} 米` : '缺真实水深'
          } + 小夹爪尺寸不足）；维修框架适用性待核`
        : '尝试合并打包（⚠️ 含高危工程越界预警）',
      tag: '纠偏',
      evidence: EVIDENCE_INDEX.tr0242,
    },
    {
      field: '排班与业主禁忌',
      before: '未记录禁忌，周四短会待确认',
      after: '周四短会免跑（已释放排班），预计元旦后进场；禁发公司介绍、禁早提价格、资料室整套旧片禁外发',
      tag: '新增',
      evidence: EVIDENCE_INDEX.wxQiu4,
    },
  ];
}

/* ========================= 场景 B：北洄河桥梁 ========================= */

export function composeBridgeSampleCoverNote(config: BridgeSampleConfig): string {
  const layoutText =
    config.orientationMode === 'landscape_fixed'
      ? '已由 A4 竖版改为「A4 横向自适应列宽」，完整保留第 7 列「现场备注」，解决许工反馈的打印裁切问题'
      : '⚠️ 当前仍为 A4 竖版（打印时最右第 7 列「现场备注」会被裁切）';

  return `贺工，望桐桥 P07 巡查影像索引一页样例 PDF 已按小许的 7 列格式调好（${layoutText}）：
- 已隐去沧汀公司名与 Logo，方便您直接拿去给袁工带上周二例会；
- 已显著标注「样例（往期演示素材，非望桐桥实拍）」，避免例会上被误会未批先进场；
- 严格遵循袁工要求仅做客观位置与视频秒级跳转索引，不写任何“病害等级/检测评定结论”，免得影响桥养中心后续盖章。`;
}

export function composeBridgeHePrivateQuote(
  singleBridgePriceWan: string,
  sonarConfirmed = false,
): string {
  const clean = singleBridgePriceWan.trim();
  const priceText = isValidPositivePrice(clean) ? `${clean} 万元` : PRICE_SLOT_TOKEN;

  const machineBlock = sonarConfirmed
    ? `2. 【汐眼 S2 整机采购报价（沅砺自用 · 已含图像声呐选配）】：
   按您刚确认的浑水拍桥墩需求，已在标准观察包（主机+控制端+照明+可见光相机）基础上增列「选配：高分辨图像声呐模块」，抬头单开「沅砺工程」私发给您核对。`
    : `2. 【汐眼 S2 整机采购报价（沅砺自用）】：
   标准观察包（主机+控制端+照明+可见光相机）渠道报价单已备好；您周五说还要问下现场干活同事提的选配配件（比如定位附件或声呐），您确认配件清单后我一并塞进沅砺抬头的正式报价单发您。`;

  return `贺工，咱们内部单聊的价格我单独发您微信（抬头开「沅砺工程」，绝不混进给袁工的那份例会样例里）：

1. 【望桐桥单座水下巡查服务价】：
   上次电话里聊的 6.8 万是望桐+南渡两座桥不含差旅的粗估；周五现场袁工明确南渡桥没列进计划，只先做望桐桥 1 座。我刚找商务闫姐按单桥单趟（含工程人员排期、差旅及全套点位索引交付）重新核了底价，单趟为 ${priceText}。

${machineBlock}`;
}

export function computeSceneBCrmDiffs(
  singleBridgePriceWan: string,
  config: BridgeSampleConfig,
  sonarConfirmed = false,
): CrmDiffItem[] {
  const valid = isValidPositivePrice(singleBridgePriceWan);
  return [
    {
      field: '巡查范围与预估金额',
      before: '6.8 万元（望桐、南渡两座桥粗估，未算差旅）',
      after: valid
        ? `${singleBridgePriceWan.trim()} 万元（仅望桐桥 1 座含差旅核定价；南渡桥未列处里计划已剔除）`
        : '待填单桥核定价（南渡桥已剔除，仅核望桐桥 1 座含差旅）',
      tag: '纠偏',
      evidence: SCENE_B_EVIDENCE.tr1_0046,
    },
    {
      field: '进场排班与交付物状态',
      before: '代理催 12/22 周二机器直接进场',
      after:
        config.orientationMode === 'landscape_fixed'
          ? '已叫停盲目进场；P07 七列白牌样例页已修复 A4 横向打印缺列，待袁工例会通过后排工程出勤'
          : '已叫停盲目进场；P07 样例第 7 列打印裁切待切横版修复',
      tag: '纠偏',
      evidence: SCENE_B_EVIDENCE.wxHePdfClip,
    },
    {
      field: '渠道双轨隔离与自购配件',
      before: 'S2 彩页寄过，机器价格给一份',
      after: `给袁工样例严禁带沧汀名、严禁写病害评定结论；S2 购机价${
        sonarConfirmed ? '（已确认加配图像声呐）' : ''
      }单开「沅砺工程」抬头私发贺旭`,
      tag: '新增',
      evidence: SCENE_B_EVIDENCE.wxHeWhiteLabel,
    },
  ];
}

/* ========================= 场景 A：湾屿理工 ========================= */

export function composeWeiEngineeringDraft(exactLoanerDate: string | null = null): string {
  const scheduleLine = exactLoanerDate
    ? `- 博士生刚跑通了 Python 时间戳脚本，水池管理员已敲定 **${exactLoanerDate} 全天** 借测（走押金借用流程），请工程排期表正式锁死该日档期；`
    : `- 上周五学校水池有本科生上课且先验数据未发车；他们预计 **12 月 28 日那周** 约水池管理员借测（校方可走押金借用流程），先帮我在工程排期表预占一下档期；`;

  return `阿巍，刚跟湾屿理工周岚老师和博士生唐沐当面对完，回答你问的实验场景，顺便请你帮核两件事 + 预占个借测排班：

1. 【他们具体做什么实验】：
   视觉相机 + 惯导（IMU）+ 水听器多传感器逐帧时间同步实验（训练需要干净图像，不要把时间和深度 OSD 烧死在画面右下角）。
2. 【周五午饭前急需你帮调两样东西】：
   - 上次展会那台拍的水池无时间/深度烧字原片：截取 20～30 秒放板走一走的片段（不要上面有人游泳那段，他们怕师弟误放进论文；最好 25fps，走网盘原文件别让微信压缩）；
   - 查清展会那台刷过两版固件的机器，导出的逐帧时间戳到底是「设备端硬件采集时刻」还是「上位机电脑接收时刻」（若是接收端需说明延时抖动），先给几行接口返回样例数据让博士生用 Python 试读（ROS 2 非必需）。
3. 【样机借测排班 & 官网错链】：
   ${scheduleLine}
   - 顺便转官网同事：官网“二次开发”点进去错挂成了以前比赛的小船图片，抽空换一下。`;
}

export function composeTangStudentDraft(): string {
  return `唐博士，今天聊的几个技术点我已同步给我们工程同事阿巍核查那台双固件样机了，跟你对齐下节奏：

1. **接口样数据与时钟基准（随附 CSV 样例先供你跑 Python）**：我们先抽几行真实的逐帧时间戳返回样例（CSV/JSON）发你用 Python 跑脚本，同时确认清楚时间戳是设备采集端触发还是电脑接收端（含延时说明），ROS 2 桥你们后续按需自接即可。
2. **无烧字水池原片**：挑一段 20～30 秒水池放板测试、无右下角时间深度字样、无人游泳的未压缩原片（优先 25fps），用网盘链接发你，不走微信直传压缩。
3. **水池借测排期**：按咱们定的，等你跑通样数据觉得没问题，我们预留了 **12 月 28 日那周** 的样机档期（可配合学校走借用押金手续），届时你跟水池管理员敲定哪天告诉我即可。`;
}

export function composeZhouGroupQuoteDraft(
  splitSingleUnit: boolean,
  unitPriceWan: string,
): string {
  const clean = unitPriceWan.trim();
  const priceText = isValidPositivePrice(clean) ? `${clean} 万元` : PRICE_SLOT_TOKEN;

  if (!splitSingleUnit) {
    return `周老师、唐博士好，按展台交流的双机方案，先发一份两台「汐眼 S2」移动观测平台合计 48 万元整的打包报价单供参考（详见群文件）。`;
  }

  return `周老师、唐博士好，今天当面沟通的「汐眼 S2」科研配置拆分报价方案我整理好了，直接发咱们群里（采用普通未加密 PDF 直传，点开就能看）：

1. **主报价单（1 套科研标准配置）**：含汐眼 S2 主机、控制端、照明、可见光相机及科研 Python 二次开发数据接口清单，单套核定报价为 ${priceText}（方便您留出充裕经费采购外部相机、标定架与隔振台，不触碰大额单一来源审批门槛）。
2. **选配单列项（二号机独立选配参考）**：已按您要求将第二台主机作为独立选配附件单列在附表，后续等陈老师院里签字定下来随时可单独增补或合并核算。
3. **开票配合说明**：我司支持开具增值税专用发票「水下机器人设备」名目，若涉及现场测试支持也可按学校财务要求拆分「技术服务费」，看您本子科目怎么顺手都行。`;
}

export function computeSceneACrmDiffs(
  splitSingleUnit: boolean,
  unitPriceWan: string,
  exactLoanerDate: string | null = null,
): CrmDiffItem[] {
  const valid = isValidPositivePrice(unitPriceWan);
  return [
    {
      field: '预估金额与采购拆单',
      before: '48 万元 ｜ 意向 2 台（按实验室全年总上限填报）',
      after: splitSingleUnit
        ? valid
          ? `${unitPriceWan.trim()} 万元（一期 1 套科研包主报；二号机单列选配待陈老师签字，避开 48 万单一来源红线）`
          : '待填单套核定价（已拆为 1 套主报 + 二号机单列选配，挤出 48 万总经费泡沫）'
        : '48 万元双机整单（⚠️ 触发高校财务单一来源追问高危红线）',
      tag: '纠偏',
      evidence: SCENE_A_EVIDENCE.tr0502,
    },
    {
      field: '技术成单生死线',
      before: '想看 S2 开发接口，聊了双机同步',
      after: '惯导+水听器+视觉同步：需 20-30s 无烧字水池放板原片（禁压缩/禁游泳画面）+ 固件采集端逐帧时间戳 Python 样数据',
      tag: '纠偏',
      evidence: SCENE_A_EVIDENCE.tr0139,
    },
    {
      field: '样机借测排班与群禁忌',
      before: '问能不能带一台去学校水池',
      after: exactLoanerDate
        ? `Python 样数据已验通，正式锁定 ${exactLoanerDate} 全天水池借测（走押金）；群发报价严禁加密附件`
        : '12/18 水池有课未发车；已预占 12/28 那周借测档期（可走押金）；群发报价严禁加密附件',
      tag: '新增',
      evidence: SCENE_A_EVIDENCE.tr0709,
    },
  ];
}
