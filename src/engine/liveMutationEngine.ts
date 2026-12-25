import type {
  ActionItemId,
  BreakingSignalPreset,
  CalendarDayKey,
  CanvasTab,
  LiveContextMutations,
  SwimlaneEvent,
} from '../types/copilot';

export const INITIAL_LIVE_MUTATIONS: LiveContextMutations = {
  reservoirDepthMeters: null,
  bridgeSonarConfirmed: false,
  bridgeThuInspectionAdded: false,
  labExactDateConfirmed: null,
  customEvents: [],
};

export const BREAKING_SIGNAL_PRESETS: BreakingSignalPreset[] = [
  {
    id: 'sig-depth',
    badge: '砚湖突发微信',
    title: '老吕补发：拦污栅水深查清约 9.5 米',
    rawMessage:
      '老吕刚托小方发来微信：问过值班长了，进水口拦污栅那团东西的位置水深大概 9.5 米，平板里去掉字的那张露旧绳局部照片也发过来了。',
  },
  {
    id: 'sig-bridge-sonar',
    badge: '北洄河晚间回信',
    title: '贺旭确认自购加配声呐 + 袁工约周四下午看水尺',
    rawMessage:
      '贺工刚回微信：问过干活的了，浑水拍桥墩得加配一个图像声呐，让连标准包一起出沅砺抬头报价；另外袁工问周四下午能不能顺道去望桐桥岸上看一眼水尺？',
  },
  {
    id: 'sig-lab-date',
    badge: '湾屿理工进展',
    title: '唐沐跑通 Python 样数据，敲定 12/30 借测水池',
    rawMessage:
      '唐沐刚发消息：你发的几行时间戳 CSV 用 Python 脚本跑通对齐了！水池管理员说 12 月 30 日（下周三）全天没课，咱们样机能排那天过去吗？',
  },
];

export interface LiveMutationOutcome {
  matched: boolean;
  nextMutations: LiveContextMutations;
  replyText: string;
  mutationsApplied: string[];
  openCanvasTab?: CanvasTab;
  openActionId?: ActionItemId;
}

function inferDayKeyFromText(text: string): { dayKey: CalendarDayKey; dateLabel: string } {
  if (/明天|周三|礼拜三|23\s*[号日]/.test(text)) {
    return { dayKey: '12/23', dateLabel: '12/23 周三' };
  }
  if (/后天|周四|礼拜四|24\s*[号日]/.test(text)) {
    return { dayKey: '12/24', dateLabel: '12/24 周四' };
  }
  if (/周五|礼拜五|25\s*[号日]/.test(text)) {
    return { dayKey: '12/25', dateLabel: '12/25 周五' };
  }
  if (/下周|28|29|30|31|元旦|节后/.test(text)) {
    return { dayKey: '12/28+', dateLabel: '下周 / 节后' };
  }
  return { dayKey: '12/22', dateLabel: '12/22 今日晚间' };
}

function inferTimeSlotFromText(text: string): string {
  const clockMatch = text.match(/(?:上午|下午|晚上|明早|傍晚)?\s*(\d{1,2}\s*(?:点半|点|\:\d{2}))/);
  if (clockMatch?.[0]) return clockMatch[0].trim();
  if (/上午|早上|早间/.test(text)) return '上午';
  if (/中午|午饭/.test(text)) return '中午前';
  if (/下午/.test(text)) return '下午';
  if (/晚上|今晚|明晚/.test(text)) return '晚间';
  return '待办提醒';
}

/**
 * 活状态变更解析引擎：
 * 当林可把新收到的客户突发微信或口头日程指令丢进聊天框时，真正修改全局状态、待发草稿与双泳道排班周历。
 */
export function tryApplyLiveSalesMutation(
  rawInput: string,
  current: LiveContextMutations,
): LiveMutationOutcome | null {
  const text = rawInput.trim();

  // 1. 识别水库水深补充信息（如“水深 9.5 米” / “水深查到了是 8 米”）
  const depthMatch = text.match(
    /(?:拦污栅|进水口|砚湖|老吕|吕师傅|值班长|水深)[^。！？\n]{0,25}?(\d+(?:\.\d+)?)\s*米/,
  );
  if (depthMatch && /水深|拦污|老吕|小方|砚湖/.test(text) && !/16\s*米\s*[？?]/.test(text)) {
    const meters = depthMatch[1];
    const next: LiveContextMutations = {
      ...current,
      reservoirDepthMeters: meters,
    };
    return {
      matched: true,
      nextMutations: next,
      replyText: `收到！已将砚湖水库拦污栅实测水深 **${meters} 米**（及平板脱敏局部图）同步进全局状态，无需再作为漏问项追问邱主任，研发评估单与项目卡也已同步更新。`,
      mutationsApplied: [
        `消除「水深漏问」风险缺口 → 已写入实测水深约 ${meters} 米`,
        '已自动更新《发业主邱主任清单》（删去重复问水深句，改为确认停机窗口）',
        `已自动更新《内部工具研发评估单》与 CT-26114 项目卡水深参数（${meters} 米）`,
      ],
      openCanvasTab: 'deliverable',
      openActionId: 'c-internal',
    };
  }

  // 2. 识别北洄河贺旭补充“图像声呐”配件 & 周四看水尺排班联动
  if (/(?:图像声呐|声呐)/.test(text) || (/望桐桥|水尺|袁工/.test(text) && /周四/.test(text))) {
    const addSonar = /(?:图像声呐|声呐)/.test(text);
    const addThuVisit = /周四/.test(text) && /(?:望桐|水尺|袁工|现场|岸上)/.test(text);

    const next: LiveContextMutations = {
      ...current,
      bridgeSonarConfirmed: current.bridgeSonarConfirmed || addSonar,
      bridgeThuInspectionAdded: current.bridgeThuInspectionAdded || addThuVisit,
    };

    const applied: string[] = [];
    if (addSonar) {
      applied.push('已将「选配：图像声呐（浑水桥墩成像）」写入私发贺旭的沅砺自购机报价草稿');
    }
    if (addThuVisit) {
      applied.push(
        '排班冲突校验通过：12/24 周四上午砚湖短会已免跑释放，已将「周四下午 · 望桐桥岸上看水尺」排入个人泳道',
      );
    }

    return {
      matched: true,
      nextMutations: next,
      replyText:
        '已帮你核完日程并更新好报价单：**周四（12/24）上午砚湖水库短会你本来就免跑空出来了**，下午顺道去望桐桥岸上看水尺完全不撞车！同时沅砺自购 S2 的「图像声呐」选配项也已补进私发贺工的草稿里。',
      mutationsApplied: applied,
      openCanvasTab: addThuVisit ? 'calendar' : 'deliverable',
      openActionId: addSonar ? 'b-he-quote' : undefined,
    };
  }

  // 3. 识别湾屿理工唐沐跑通 Python 样数据 & 敲定具体借测日期（如 12月30日）
  if (/(?:唐沐|水池|借测|管理员|python)/i.test(text) && /(?:12\s*月\s*\d{1,2}|下周[一二三四五]|30\s*[号日]|跑通)/.test(text)) {
    const dateHit =
      text.match(/12\s*月\s*\d{1,2}\s*[日号]?(?:（[^）]+）)?/)?.[0] ?? '12月30日（下周三）';
    const next: LiveContextMutations = {
      ...current,
      labExactDateConfirmed: dateHit,
    };
    return {
      matched: true,
      nextMutations: next,
      replyText: `太棒了，最关键的时间戳卡点过了！我已把工程排班泳道里的湾屿理工借测从“12/28 那周待定”正式锁定为 **${dateHit} 全天**，并同步更新了给工程魏巍的排期单。`,
      mutationsApplied: [
        `技术卡点状态更新：Python 逐帧时间戳样数据已验证通过`,
        `工程组 S2 样机排班泳道已锁定具体档期：${dateHit} 全天（湾屿理工水池）`,
      ],
      openCanvasTab: 'calendar',
    };
  }

  // 4. 识别用户自由输入的日程/提醒创建指令（如“提醒我明天十点给闫姐打电话核差旅”）
  if (/^(?:提醒我|帮我记一下|帮我排|记个日程|约一下|排一下|别忘了)/.test(text)) {
    const { dayKey, dateLabel } = inferDayKeyFromText(text);
    const timeSlot = inferTimeSlotFromText(text);
    const cleanedTitle = text
      .replace(/^(?:提醒我|帮我记一下|帮我排个?|记个日程|约一下|排一下|别忘了)[，：:\s]*/, '')
      .slice(0, 36);

    const conflictHint =
      dayKey === '12/24'
        ? '（周四上午砚湖短会已免跑，当日档期宽松无冲突）'
        : dayKey === '12/25' && /上午|中午/.test(timeSlot)
          ? '（注意：周五 12:00 前还需回贺旭砚湖概算，已并排提醒）'
          : '（已核对现有排班无冲突）';

    const newEv: SwimlaneEvent = {
      id: `custom-ev-${Date.now()}`,
      dayKey,
      lane: 'personal',
      timeSlot,
      title: cleanedTitle || text,
      subtitle: `林可手动新增日程 ${conflictHint}`,
      status: 'custom_added',
      projectShort: '个人提醒',
    };

    return {
      matched: true,
      nextMutations: {
        ...current,
        customEvents: [...current.customEvents, newEv],
      },
      replyText: `好嘞，已帮你排进 **${dateLabel}（${timeSlot}）** 的个人日程泳道${conflictHint}。`,
      mutationsApplied: [`新增日程块：${dateLabel} ${timeSlot} · ${newEv.title}`],
      openCanvasTab: 'calendar',
    };
  }

  return null;
}

/* ========================= 湾屿理工真实可下载 CSV 样数据与 Python 验证脚本 ========================= */

export const LAB_TIMESTAMP_CSV_FILENAME = 'xiyan_s2_pool_25fps_timestamps_sample.csv';

export const LAB_TIMESTAMP_CSV_CONTENT = `frame_seq,device_capture_pts_us,host_recv_ts_us,clock_source,depth_m,water_temp_c,osd_burned
10038,1765865240040000,1765865240046210,firmware_monotonic_sync,1.42,18.6,false
10039,1765865240080000,1765865240085980,firmware_monotonic_sync,1.42,18.6,false
10040,1765865240120000,1765865240126450,firmware_monotonic_sync,1.43,18.6,false
10041,1765865240160000,1765865240166120,firmware_monotonic_sync,1.43,18.6,false
10042,1765865240200000,1765865240206890,firmware_monotonic_sync,1.44,18.6,false
10043,1765865240240000,1765865240246040,firmware_monotonic_sync,1.44,18.6,false`;

export const LAB_PYTHON_VERIFY_SNIPPET = `import csv

# 汐眼 S2 科研接口逐帧时间戳对齐示例（25fps 无 OSD 烧字干净流）
# device_capture_pts_us: 设备端 CMOS 曝光硬件采集微秒时间戳（推荐用于惯导/水听器同步）
with open("${LAB_TIMESTAMP_CSV_FILENAME}", newline="", encoding="utf-8") as f:
    rows = list(csv.DictReader(f))

intervals_ms = [
    (int(rows[i]["device_capture_pts_us"]) - int(rows[i - 1]["device_capture_pts_us"])) / 1000.0
    for i in range(1, len(rows))
]
latencies_ms = [
    (int(r["host_recv_ts_us"]) - int(r["device_capture_pts_us"])) / 1000.0 for r in rows
]
print(f"帧间隔(ms): {intervals_ms} | 上位机传输平均延时: {sum(latencies_ms)/len(latencies_ms):.2f} ms")`;
