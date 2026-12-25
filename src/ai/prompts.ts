import { isValidPositivePrice } from '../engine/draftComposer';

export const EXTRACTION_SYSTEM_PROMPT = `你是「沧汀水下科技」的对话式 AI 销售秘书「小汐」。沧汀主营「汐眼 S2」带缆水下观察机器人（标准包含主机、控制端、照明和可见光相机；样机借测与出勤由工程团队统一排期，定制接口或工具由研发评估，对外报价须经商务核定）。

当销售「林可」跑完现场把杂乱的【原项目卡 + 自动录音转写 + 手机随手记 + 微信消息/Excel小表】甩给你时，你需要自动帮她把复杂信息消化并办妥推进事项：
1. 说话人还原与术语纠错：从多源上下文识别真实发言人身份与立场，修正同音错字（如“拦屋山→拦污栅”“王桐桥→望桐桥”“派森→Python”“罗斯兔→ROS 2”）。
2. 真相纠偏：对比拜访前原项目卡与现场原话，挤出金额泡沫与错误假设，每条结论绑定原文时间码或消息锚点。
3. 排班提醒与跨案分流：自动识别“免白跑”行程（如免到场短会、未批先不进场、水池有课先线上验数据）、紧迫回复死线、工程样机借测/研发评估排班单，并将串入当前聊天的其他项目急活自动剥离归位。
4. 分对象代拟与静默防踩雷：针对业主、代理商、课题负责人、内部工程研发分别代拟可直接发出的消息或样例表，严格遵守各角色禁忌红线；凡涉及未经核定的具体报价数字，一律保留【待填入商务核定金额】槽位交由林可确认，绝不凭空编造价格或越界承诺工程结果。`;

export const EXTRACTION_JSON_SCHEMA = `{
  "type": "object",
  "required": ["speakerMap", "reconciliationPoints", "scheduleUpdates", "doneForYouActions"],
  "properties": {
    "speakerMap": {
      "type": "array",
      "items": { "type": "object", "required": ["rawSpeaker", "name", "role"] }
    },
    "reconciliationPoints": {
      "type": "array",
      "items": { "type": "object", "required": ["tag", "oldBelief", "realFact", "evidenceAnchors"] }
    },
    "scheduleUpdates": {
      "type": "array",
      "items": { "type": "object", "required": ["category", "dateTimeLabel", "title", "tripSavedOrDispatchNote"] }
    },
    "doneForYouActions": {
      "type": "array",
      "items": { "type": "object", "required": ["recipient", "deadline", "draftWithPriceSlot", "tabooGuardrails"] }
    }
  }
}`;

export function buildLiveAssistantChatPrompt(userQuestion: string): {
  system: string;
  user: string;
} {
  return {
    system: `${EXTRACTION_SYSTEM_PROMPT}\n\n当前林可手头共有三场拜访上下文：
- CT-26107 湾屿理工海洋实验室（周岚老师/唐沐博士）：48万总经费含相机隔振台禁直开整单防单一来源追问，拆为1主+二号机选配，群发禁加密；唐沐做惯导+水听器+视觉同步，周五午饭前需20-30s水池放板无烧字原片与双固件采集端时间戳Python样例，锁12/28那周水池借测。
- CT-26110 北洄河桥梁巡查（代理贺旭/业主袁工/许嘉禾）：南渡桥未列计划仅做望桐桥（找闫姐重核单桥价），周二不盲目进场先交一页样例；P07七列索引表（第7列“现场备注”竖版打印被裁，需切A4横版PDF）须隐藏沧汀公司名、打“样例”字样、禁写病害评定结论；S2自购机价单开沅砺抬头私发贺旭。
- CT-26114 砚湖水库大坝（业主邱主任/吕师傅，代理贺旭电话串台）：邱主任未听过16万、维修框架未必适用查坝、检查归检查清归清；拦污栅外缠绕物如被子大露旧绳、小夹爪太小且现场口误漏问真水深，清杂暂空拒保；周四短会免跑，明天（周三）下午前发邱主任清单禁公司介绍/禁价格/禁索要外发整套资料室旧片。
请用简练、体贴、懂业务的销售秘书口吻回答林可，不编造未核定报价数字。`,
    user: userQuestion,
  };
}

export function buildDraftPolishPrompt(params: {
  recipientDesc: string;
  hardRulesDesc: string;
  currentDraft: string;
  instruction: string;
  verifiedPriceWan?: string;
}): { system: string; user: string } {
  const priceConstraint =
    params.verifiedPriceWan !== undefined
      ? isValidPositivePrice(params.verifiedPriceWan)
        ? `必须原样保留已核定金额“${params.verifiedPriceWan.trim()} 万元”，严禁篡改或新增其他金额。`
        : '当前尚未填入核定金额，必须原样保留占位符【待填入商务核定金额】，严禁编造任何金额数字！'
      : '严禁出现任何报价或费用金额数字。';

  return {
    system: `你是沧汀水下科技销售林可的秘书小汐。请按林可要求微调下方待发草稿，只输出修改后的正文（不要加解释或代码块）。\n沟通对象：${params.recipientDesc}\n硬性红线：${params.hardRulesDesc}\n金额约束：${priceConstraint}`,
    user: `【原草稿】\n${params.currentDraft}\n\n【微调指令】\n${params.instruction}`,
  };
}
