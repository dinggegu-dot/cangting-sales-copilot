import { SCENE_A_EVIDENCE } from '../data/sceneA';
import { SCENE_B_EVIDENCE } from '../data/sceneB';
import { EVIDENCE_INDEX } from '../data/sceneC';
import type { EvidenceRef, ProjectCaseId } from '../types/copilot';

export interface LocalAnswerResult {
  text: string;
  evidences: EvidenceRef[];
  suggestDropCaseId?: ProjectCaseId;
}

/**
 * 零延迟本地跨三案智能问答与排班检索引擎（当用户未配置外部 API Key 时立即精准作答并附原文锚点）
 */
export function answerSalesQuestionLocally(
  rawQuery: string,
  droppedCases: ProjectCaseId[],
): LocalAnswerResult {
  const q = rawQuery.trim().toLowerCase();

  // 1. 排班、日程、周四开会、样机档期
  if (/(排班|日程|行程|撞车|周四|免跑|哪天|档期|样机|借测|排期)/.test(q)) {
    if (/周四|水库.*会|短会/.test(q)) {
      return {
        text: '周四（12月24日）砚湖水库的交接班短会**你不用专门跑过去**！邱主任在 12/22 17:10 微信里已明确回复，我已经帮你释放了周四上午的外勤排班；你只需在**明天（周三）下午前**把需水库配合找的资料与人员清单发给他分发即可。',
        evidences: [EVIDENCE_INDEX.wxQiu2, EVIDENCE_INDEX.wxQiu1],
        suggestDropCaseId: droppedCases.includes('sceneC') ? undefined : 'sceneC',
      };
    }
    if (/湾屿|水池|28|二十八|借/.test(q)) {
      return {
        text: '湾屿理工的水池借测排在 **12 月 28 日那周**（校方可走借用押金手续）。12/18（上周五）既撞了你去北洄河的外勤，学校水池也有本科生上课，且唐沐要求**先拿到 25fps 无烧字原片和 Python 时间戳样数据跑通脚本**再发车，避免白跑一趟。',
        evidences: [SCENE_A_EVIDENCE.tr0414, SCENE_A_EVIDENCE.tr0709],
        suggestDropCaseId: droppedCases.includes('sceneA') ? undefined : 'sceneA',
      };
    }
    return {
      text: '我帮你把三场项目的排班与工程资源串好了：\n1. **免白跑释放**：12/24 周四砚湖水库短会免到场；北洄河望桐桥已叫停盲目进场（先过例会样例）；\n2. **本周硬死线**：今日优先给贺旭回执望桐桥 P07 横版 PDF → 明天（周三）下午前发邱主任资料清单 → 周五 12:00 前回贺旭水库概算；\n3. **工程/研发排班**：锁 **12/28 那周** 湾屿理工水池借测样机 + 提报砚湖水库小夹爪研发评估及**元旦后**坝检预排期。可点右上角「排班提醒」随时勾选确认。',
        evidences: [EVIDENCE_INDEX.wxQiu2, SCENE_B_EVIDENCE.tr2_0038, SCENE_A_EVIDENCE.tr0709],
    };
  }

  // 2. 场景 B：望桐桥 P07、打印缺最右列、白牌、6.8万、买机器
  if (/(望桐|7号|p07|最右|一列|pdf|打印|袁工|北洄河|南渡|6\.8|六万八|买机器|白牌|病害)/.test(q)) {
    if (/(最右|一列|pdf|打印|p07|7号)/.test(q)) {
      return {
        text: '许嘉禾给的《望桐桥巡查影像索引.xlsx》共 7 列（`桥名｜桥墩编号｜朝向｜拍摄时间｜原始文件名｜视频时间点｜现场备注`），A4 竖版打印时最右边第 7 列**「现场备注」**被裁掉了。我已在北洄河事项卡里帮你切成了 **A4 横向自适应版式**，同时保留了**去沧汀公司名、打“样例”水印、不写病害评定结论**三条保护。',
        evidences: [SCENE_B_EVIDENCE.wxHePdfClip, SCENE_B_EVIDENCE.wxHeWhiteLabel, SCENE_B_EVIDENCE.tr2_0133],
        suggestDropCaseId: droppedCases.includes('sceneB') ? undefined : 'sceneB',
      };
    }
    return {
      text: '北洄河桥梁有两个关键隔离点：\n1. **给袁工（业主）的一页样例**：必须隐去沧汀公司名（贺旭白牌转交）、打上“样例”防误会未批先进场，且严禁写病害等级评定结论（免得卡盖章）；\n2. **给贺旭（沅砺）的价格**：原 6.8 万算的是两座桥不含差旅，现在南渡桥没列计划，需找闫姐重核**望桐单桥价**；另外 S2 整机采购是沅砺自己想买，抬头必须单开沅砺私发贺旭，绝不能混进袁工那份材料里。',
      evidences: [SCENE_B_EVIDENCE.tr1_0046, SCENE_B_EVIDENCE.tr2_0158, SCENE_B_EVIDENCE.wxHeWhiteLabel],
      suggestDropCaseId: droppedCases.includes('sceneB') ? undefined : 'sceneB',
    };
  }

  // 3. 场景 A：湾屿理工 48万、单一来源、时间戳、Python、魏巍、加密
  if (/(48|四十八|单一来源|周老师|周岚|唐沐|时间戳|水印|原片|python|派森|ros|罗斯兔|魏巍|湾屿|加密)/.test(q)) {
    if (/(魏巍|实验|时间戳|水印|原片|python|ros)/.test(q)) {
      return {
        text: '可以直接这样回工程魏巍：唐沐博士在做**视觉相机 + 惯导 + 水听器多传感器逐帧时间同步实验**。需要两样东西赶在周五午饭前给他：① 展会那台拍的 20-30s 水池放板**无右下角时间深度烧字**的未压缩原片（优先 25fps，避开有人游泳片段）；② 查清刷过两版固件的机器导出的是**设备端采集时刻**还是**电脑接收时刻**，先给几行接口返回样数据供他用 Python 试跑（ROS 2 非必需）。',
        evidences: [SCENE_A_EVIDENCE.tr0122, SCENE_A_EVIDENCE.tr0139, SCENE_A_EVIDENCE.tr0219, SCENE_A_EVIDENCE.wxWei],
        suggestDropCaseId: droppedCases.includes('sceneA') ? undefined : 'sceneA',
      };
    }
    return {
      text: '周岚老师实验室的 48 万是本子总经费（还得买外部相机、标定架和隔振台），**绝对不能直接开 48 万报价单**，否则学校财务会追问“单一来源”采购依据。正确做法是：**主报价单只报 1 套 S2 科研配置，把二号机单列为选配**（等陈老师院里签字再算），直接发上次那个微信群，且**千万别给附件设密码加密**。',
      evidences: [SCENE_A_EVIDENCE.tr0502, SCENE_A_EVIDENCE.tr0645],
      suggestDropCaseId: droppedCases.includes('sceneA') ? undefined : 'sceneA',
    };
  }

  // 4. 场景 C：砚湖水库 水深、16万、邱主任、机械爪、拦污栅
  if (/(水深|16|十六|邱主任|吕师傅|老吕|拦污|水草|爪|清杂|清理|砚湖|资料室)/.test(q)) {
    if (/水深/.test(q)) {
      return {
        text: '砚湖水库进水口拦污栅处的**真实水深现场漏问了，目前未知**！录音 `01:12` 你刚问“大概是多深”时顺嘴提了贺工发的“十六”，老吕否定是 16 米，邱主任随即打断追问是不是 16 万报价，话题被带偏后直到散会都没补问出实数。我已把核实真实水深写进明天发邱主任的清单，并在拿到水深和研发评估前锁住了清杂报价承诺。',
        evidences: [EVIDENCE_INDEX.tr0112, EVIDENCE_INDEX.memo4],
        suggestDropCaseId: droppedCases.includes('sceneC') ? undefined : 'sceneC',
      };
    }
    return {
      text: '砚湖水库（CT-26114）有三条核心边界：\n1. **16 万全包已推翻**：邱主任没听过 16 万、指出维修框架未必适用查坝，且要求“检查是检查，清是清”；\n2. **清杂暂空拒保**：水下拦污栅外缠绕物像一床被子大且露旧绳，S2 小机械爪太小且缺水深，周五给贺旭只报一期迎水面坝检（需填商务核价槽），清杂留空；\n3. **发邱主任三禁忌**：禁附公司介绍、禁早提价格、资料室整套旧片禁要求外发。',
      evidences: [EVIDENCE_INDEX.tr0143, EVIDENCE_INDEX.tr0242, EVIDENCE_INDEX.tr0302, EVIDENCE_INDEX.wxQiu4],
      suggestDropCaseId: droppedCases.includes('sceneC') ? undefined : 'sceneC',
    };
  }

  return {
    text: '我在呢！你可以直接点下方托盘把 **砚湖水库 / 北洄河桥梁 / 湾屿理工** 的现场材料包甩给我自动办妥事项，或者直接问我诸如：“周四水库开会要去吗？”、“望桐桥 P07 打印缺哪一列？”、“为什么不能给周老师开 48 万整单？”、“砚湖水深是多少米？”',
    evidences: [],
  };
}
