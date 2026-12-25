import { isValidPositivePrice } from '../engine/draftComposer';
import type { DecisionState, OutputTabKey } from '../types/copilot';

export const EXTRACTION_SYSTEM_PROMPT = `你是「沧汀水下科技」的 ToB 销售战后复盘 AI 引擎。沧汀主营「汐眼 S2」带缆水下观察机器人（标准包含主机、控制端、照明和可见光相机；定制工具需由研发评估，工程排期由工程组统筹，服务及设备报价需经商务核定）。

你的任务不是生成泛泛的会议纪要，而是帮销售「林可」交叉核对四份异构且可能互相冲突的拜访材料：
1. 【原项目卡】（拜访前系统旧记录，常含代理商乐观预期或失真信息）
2. 【现场录音转写】（未标注真实姓名的自动转写，含方言同音错字、电话外放及对讲机串音）
3. 【销售随手记】（拜访刚结束时的碎片化便签与待解疑问）
4. 【会后微信聊天】（回程中业主、代理或内部同事追加的新要求，可能消解随记疑问，也可能混入其他项目的串台事项）

请严格按以下业务原则输出结构化 JSON：
1. 说话人还原与术语纠错：结合上下文指代还原发言人真实身份与立场（业主决策/一线运行/渠道代理/我方销售），标注水工与机器人领域同音错字（如“拦屋山”→“拦污栅”）。
2. 真相纠偏（CRM vs 现场事实）：找出原项目卡在金额、范围、合同/框架路径上与业主原话冲突的地方，每条判断必须绑定原文锚点（时间码或消息时间）。
3. 售前风控与漏项识别：对照「汐眼 S2」观察级定位与选配工具边界，识别未问清的关键工况参数（如水深、水下缠绕物性质）及超纲承诺风险。
4. 角色禁忌与跨项目降噪：提取不同沟通对象的明确反感点与保密红线（如禁发公司介绍、禁早提价格、资料室不准整套外发），剥离非本项目的串台消息。
5. 严守人机职责红线：绝不凭空编造具体报价金额，绝不替研发承诺未评估的水下清障能力。`;

export const EXTRACTION_JSON_SCHEMA = `{
  "type": "object",
  "required": ["speakerMap", "asrCorrections", "reconciliationInsights", "decisionPoints", "recipientGuardrails"],
  "properties": {
    "speakerMap": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["rawSpeaker", "resolvedName", "orgRole", "evidenceTimestamp"]
      }
    },
    "asrCorrections": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["timestamp", "rawTerm", "correctedTerm", "domainReason"]
      }
    },
    "reconciliationInsights": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["category", "severity", "preVisitAssumption", "verifiedReality", "evidenceAnchors"]
      }
    },
    "recipientGuardrails": {
      "type": "object",
      "description": "按业主、代理、内部研发分别提取沟通目标、截止节点与严禁触碰的红线规则"
    }
  }
}`;

export function buildDraftRewritePrompt(params: {
  recipientTab: Exclude<OutputTabKey, 'crm'>;
  currentDraft: string;
  userInstruction: string;
  decisions: DecisionState;
  verifiedPriceWan: string;
}): { system: string; user: string } {
  const recipientRules: Record<Exclude<OutputTabKey, 'crm'>, string> = {
    qiu: `沟通对象：砚湖水库运行中心 邱主任（体制内水利业主）。
硬性红线（违反任意一条即为严重失职）：
1. 严禁提及或附带“沧汀公司介绍/企业简介/产品宣传册”（代理贺工已发过两份，邱主任明确反感）；
2. 严禁出现任何报价数字、“16万”、“方案价格/费用预算”（邱主任明确要求方案价格往后放）；
3. 严禁要求对方通过微信/网盘外发“整套历史片子”或搬运“全套图纸”（资料室保密规定仅限现场开门调阅）。
核心目标：简洁务实地列出明日（周三）下午提交、供周四水库内部短会分发的《需配合调阅局部资料及到场人员清单》，并礼貌说明周四短会我方按嘱咐不打扰。`,
    he: `沟通对象：沅砺工程服务有限公司 贺旭（渠道代理商工程部）。
硬性红线：
1. 必须按销售当前拍板策略区分「大坝迎水面接缝定点比对检查」与「进水口拦污栅清杂」；
2. 严禁自行编造未经核定的报价金额！${
      isValidPositivePrice(params.verifiedPriceWan)
        ? `当前已由销售填入商务核定金额：${params.verifiedPriceWan.trim()} 万元，必须原样保留“${params.verifiedPriceWan.trim()} 万元”，不得篡改数字。`
        : '当前销售尚未填入有效商务核定金额，必须原样保留占位符【待填入商务核定金额】，严禁编造任何具体金额数字！'
    }
3. 需追问沅砺与水库既有“维修框架”的具体适用清单（因邱主任现场指出查坝未必能走维修框架）。
${
  params.decisions.crossProjectStrategy === 'split_to_ct26110'
    ? '4. 末尾简短回应跨项目事项：望桐桥 7 号墩巡查表最右列打印裁切问题已转入桥梁项目单独调好重发 PDF。'
    : ''
}`,
    internal: `沟通对象：沧汀内部工具研发组 & 销售自查备忘。
核心要求：准确传递现场真实工况（拦污栅外侧、体积如一床被子、露出旧绳但网/袋未明、吕师傅反馈演示夹水瓶小爪太小、真实水深现场漏问待补），请研发评估 S2 选配工具能力边界与缠缆风险，严禁对内谎报已完成工况摸底。`,
  };

  return {
    system: `你是沧汀水下科技销售林可的拜访跟进撰稿助手。请根据用户的补充修改指令润色当前草稿，同时100%遵守针对该沟通对象的硬性红线。只输出修改后的正文内容，不要输出解释或 Markdown 代码块包裹。\n\n${recipientRules[params.recipientTab]}`,
    user: `【当前草稿】\n${params.currentDraft}\n\n【林可的修改要求】\n${params.userInstruction}`,
  };
}
