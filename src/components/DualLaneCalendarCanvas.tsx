import { motion } from 'framer-motion';
import { ArrowRight, ArrowUpRight, Check, Cpu, Sparkles, User } from 'lucide-react';
import { SCENE_A_EVIDENCE } from '../data/sceneA';
import { SCENE_B_EVIDENCE } from '../data/sceneB';
import { EVIDENCE_INDEX } from '../data/sceneC';
import type {
  ActionItemId,
  CalendarDayKey,
  EvidenceRef,
  LiveContextMutations,
  SwimlaneEvent,
} from '../types/copilot';
import { SpringMorphContent } from '../ui/MotionPrimitives';
import { SPRING_LAYOUT } from '../ui/motionTokens';

interface DualLaneCalendarCanvasProps {
  mutations: LiveContextMutations;
  confirmedSchedules: Record<string, boolean>;
  onToggleScheduleConfirm: (id: string) => void;
  bridgePdfFixed: boolean;
  onOpenAction: (actionId: ActionItemId) => void;
  onSelectEvidence: (ev: EvidenceRef) => void;
}

const DAY_COLUMNS: Array<{ key: CalendarDayKey; label: string; sub: string; isToday?: boolean }> = [
  { key: '12/18', label: '12/18 周五', sub: '已防撞期' },
  { key: '12/22', label: '12/22 周二', sub: '今日刚拜访', isToday: true },
  { key: '12/23', label: '12/23 周三', sub: '明日死线' },
  { key: '12/24', label: '12/24 周四', sub: '免跑空档' },
  { key: '12/25', label: '12/25 周五', sub: '中午前报数' },
  { key: '12/28+', label: '下周 & 节后', sub: '样机与进场' },
];

export function DualLaneCalendarCanvas({
  mutations,
  confirmedSchedules,
  onToggleScheduleConfirm,
  bridgePdfFixed,
  onOpenAction,
  onSelectEvidence,
}: DualLaneCalendarCanvasProps) {
  const baseEvents: SwimlaneEvent[] = [
    {
      id: 'ev-1218-bridge',
      dayKey: '12/18',
      lane: 'personal',
      timeSlot: '09:46 上午',
      title: '北洄河桥底现场拜访',
      subtitle: '与贺旭、袁工、许嘉禾现场核对望桐桥',
      status: 'active',
      projectShort: '北洄河',
      evidence: SCENE_B_EVIDENCE.tr1_0046,
    },
    {
      id: 'ev-1218-lab-avoid',
      dayKey: '12/18',
      lane: 'personal',
      timeSlot: '下午 · 已免空跑',
      title: '湾屿理工送样机（已拦截）',
      subtitle: '水池有本科生课且数据未验，避免外勤撞车',
      status: 'freed',
      projectShort: '湾屿理工',
      evidence: SCENE_A_EVIDENCE.tr0414,
    },
    {
      id: 'ev-1222-bridge-stop',
      dayKey: '12/22',
      lane: 'personal',
      timeSlot: '上午 · 已拦进场',
      title: '望桐桥机器进场（袁工叫停）',
      subtitle: '先带一页样例过例会，腾出今日跑砚湖水库',
      status: 'freed',
      projectShort: '北洄河',
      evidence: SCENE_B_EVIDENCE.tr2_0038,
    },
    {
      id: 'ev-1222-reservoir',
      dayKey: '12/22',
      lane: 'personal',
      timeSlot: '15:18 下午',
      title: '砚湖水库运行楼拜访',
      subtitle: '邱主任、吕师傅（贺旭电话外放串台）',
      status: 'active',
      projectShort: '砚湖水库',
      evidence: EVIDENCE_INDEX.tr0143,
    },
    {
      id: 'ev-1222-p07-fix',
      dayKey: '12/22',
      lane: 'personal',
      timeSlot: '今晚优先',
      title: bridgePdfFixed ? '✓ 望桐桥 P07 横版 PDF 已修好' : '修望桐桥 P07 第7列裁切 PDF',
      subtitle: '贺旭 17:33 跨单追催：最右列「现场备注」打印缺失',
      status: bridgePdfFixed ? 'active' : 'deadline',
      projectShort: '跨案急办',
      targetActionId: 'b-sample',
      evidence: SCENE_B_EVIDENCE.wxHePdfClip,
    },
    {
      id: 'ev-1223-qiu',
      dayKey: '12/23',
      lane: 'personal',
      timeSlot: '下午前截止',
      title: '发邱主任《资料与到场清单》',
      subtitle: '供周四短会分发 · 禁公司介绍 / 禁价格 / 禁外发整套',
      status: 'deadline',
      projectShort: '砚湖水库',
      targetActionId: 'c-qiu',
      evidence: EVIDENCE_INDEX.wxQiu1,
    },
    {
      id: 'ev-1224-skip',
      dayKey: '12/24',
      lane: 'personal',
      timeSlot: '上午 · 免跑释放',
      title: '砚湖交接班短会（不用去）',
      subtitle: '邱主任 17:10 微信确认免到场，省出半天外勤档期',
      status: 'freed',
      projectShort: '砚湖水库',
      scheduleConfirmId: 'sch-c-thursday-skip',
      evidence: EVIDENCE_INDEX.wxQiu2,
    },
    {
      id: 'ev-1225-he',
      dayKey: '12/25',
      lane: 'personal',
      timeSlot: '12:00 前死线',
      title: '回贺旭《砚湖一期坝检概算》',
      subtitle: '贺旭周五下午外出；清杂项留空拒保',
      status: 'deadline',
      projectShort: '砚湖水库',
      targetActionId: 'c-he',
      evidence: EVIDENCE_INDEX.wxHe12,
    },
    // 泳道 2：沧汀工程组样机与研发排班池
    {
      id: 'eng-1222-firmware',
      dayKey: '12/22',
      lane: 'engineering',
      timeSlot: '工程魏巍核查',
      title: '展会双固件 S2 样机查时间戳',
      subtitle: '确认硬件采集端时钟 + 导出 25fps 无烧字放板原片',
      status: 'dispatch',
      projectShort: '工程支持',
      targetActionId: 'a-wei',
      evidence: SCENE_A_EVIDENCE.wxWei,
    },
    {
      id: 'eng-1223-claw',
      dayKey: '12/23',
      lane: 'engineering',
      timeSlot: '工具研发组',
      title: '评估 S2 小夹爪拦污栅边界',
      subtitle: mutations.reservoirDepthMeters
        ? `已补水深 ${mutations.reservoirDepthMeters}m · 评估“被子大+旧绳”缠缆风险`
        : '评估“被子大+旧绳”缠缆风险（待补真实水深）',
      status: 'dispatch',
      projectShort: '研发评估',
      targetActionId: 'c-internal',
      evidence: EVIDENCE_INDEX.tr0302,
    },
    {
      id: 'eng-1228-lab',
      dayKey: '12/28+',
      lane: 'engineering',
      timeSlot: mutations.labExactDateConfirmed
        ? `${mutations.labExactDateConfirmed} · 已锁`
        : '12/28 那周预占',
      title: 'S2 样机赴湾屿理工水池借测',
      subtitle: mutations.labExactDateConfirmed
        ? 'Python 时间戳已验通 · 走学校押金借用手续'
        : '待唐沐验通 Python 样数据后与管理员定具体日',
      status: mutations.labExactDateConfirmed ? 'custom_added' : 'dispatch',
      projectShort: '样机排班',
      scheduleConfirmId: 'sch-a-loaner-1228',
      evidence: SCENE_A_EVIDENCE.tr0709,
    },
    {
      id: 'eng-post-ny-reservoir',
      dayKey: '12/28+',
      lane: 'engineering',
      timeSlot: '元旦节后待定',
      title: '砚湖迎水面接缝复查出勤',
      subtitle: '待邱主任审阅周三资料清单后敲定进场日期',
      status: 'dispatch',
      projectShort: '工程排期',
      scheduleConfirmId: 'sch-c-post-newyear',
      evidence: EVIDENCE_INDEX.tr0143,
    },
  ];

  if (mutations.bridgeThuInspectionAdded) {
    baseEvents.push({
      id: 'ev-1224-bridge-gauge',
      dayKey: '12/24',
      lane: 'personal',
      timeSlot: '下午 · 新排入',
      title: '望桐桥岸上核看水尺',
      subtitle: '利用周四上午砚湖短会免跑空档排入，零撞期',
      status: 'custom_added',
      projectShort: '北洄河动态',
    });
  }

  const allEvents = [...baseEvents, ...mutations.customEvents];

  const renderEventBlock = (ev: SwimlaneEvent) => {
    const isFreed = ev.status === 'freed';
    const isDeadline = ev.status === 'deadline';
    const isCustom = ev.status === 'custom_added';
    const isConfirmed = ev.scheduleConfirmId
      ? Boolean(confirmedSchedules[ev.scheduleConfirmId])
      : false;

    return (
      <motion.div
        layout="position"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={SPRING_LAYOUT}
        key={ev.id}
        className={`group rounded-xl border p-2.5 text-left transition-[border-color,box-shadow,background-color] duration-200 ${
          isFreed
            ? 'border-dashed border-zinc-300 bg-zinc-50/70 hover:border-zinc-400'
            : isCustom
              ? 'border-emerald-300 bg-emerald-50/60 hover:shadow-[0_6px_16px_-6px_rgba(16,185,129,0.2)]'
              : isDeadline
                ? 'border-zinc-900/20 bg-white shadow-sm hover:border-zinc-400 hover:shadow-[0_6px_18px_-6px_rgba(9,9,11,0.08)]'
                : 'border-zinc-200/80 bg-white hover:border-zinc-300 hover:shadow-[0_6px_18px_-6px_rgba(9,9,11,0.06)]'
        }`}
      >
        <div className="flex items-center justify-between gap-1.5">
          <span className="flex items-center gap-1.5 font-mono text-[10.5px] font-medium text-zinc-500">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isFreed
                  ? 'bg-zinc-400'
                  : isCustom
                    ? 'bg-emerald-500'
                    : isDeadline
                      ? 'bg-amber-500'
                      : 'bg-zinc-800'
              }`}
            />
            {ev.timeSlot}
          </span>
          <span className="text-[10px] font-medium text-zinc-400">{ev.projectShort}</span>
        </div>

        <p
          className={`mt-1 text-xs font-semibold ${
            isFreed ? 'text-zinc-500 line-through' : 'text-zinc-900'
          }`}
        >
          {ev.title}
        </p>
        <p className="mt-0.5 text-[11px] leading-snug text-zinc-500">{ev.subtitle}</p>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
          {ev.targetActionId ? (
            <button
              type="button"
              onClick={() => onOpenAction(ev.targetActionId!)}
              className="tactile-btn group/open inline-flex items-center gap-0.5 rounded-md bg-zinc-100/80 px-2 py-0.5 text-[11px] font-semibold text-zinc-900 hover:bg-zinc-900 hover:text-white"
            >
              <span>打开对应交付件</span>
              <ArrowRight className="h-2.5 w-2.5 transition-transform duration-150 group-hover/open:translate-x-0.5" />
            </button>
          ) : ev.scheduleConfirmId ? (
            <button
              type="button"
              aria-pressed={isConfirmed}
              onClick={() => onToggleScheduleConfirm(ev.scheduleConfirmId!)}
              className={`tactile-btn inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10.5px] font-medium ${
                isConfirmed
                  ? 'bg-zinc-900 text-white shadow-sm'
                  : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
              }`}
            >
              <SpringMorphContent stateKey={isConfirmed ? 'locked' : 'unlocked'}>
                {isConfirmed && <Check className="h-2.5 w-2.5 stroke-[2.5] text-emerald-400" />}
                {isConfirmed ? '已确认档期' : '点击锁档'}
              </SpringMorphContent>
            </button>
          ) : (
            <span />
          )}

          {ev.evidence && (
            <button
              type="button"
              onClick={() => onSelectEvidence(ev.evidence!)}
              className="group/ev inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10.5px] font-medium text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900"
            >
              原话
              <ArrowUpRight className="h-2.5 w-2.5 transition-transform duration-150 group-hover/ev:translate-x-0.5 group-hover/ev:-translate-y-0.5" />
            </button>
          )}
        </div>
      </motion.div>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3">
        <div>
          <h3 className="text-sm font-semibold text-zinc-900">双泳道排班与样机协同周历</h3>
          <p className="mt-0.5 text-xs text-zinc-500">
            上泳道为林可外勤与回信截点（虚线为自动拦截的白跑行程），下泳道为工程样机与研发排期
          </p>
        </div>
        {(mutations.bridgeThuInspectionAdded ||
          mutations.labExactDateConfirmed ||
          mutations.customEvents.length > 0) && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-800">
            <Sparkles className="h-3 w-3" />
            已融合最新动态排班
          </span>
        )}
      </div>

      {/* 泳道 1：林可个人外勤与死线 */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-zinc-800">
          <User className="h-3.5 w-3.5 text-zinc-500" />
          泳道 1 · 林可个人外勤防撞车与回信截点
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {DAY_COLUMNS.filter((d) => d.key !== '12/28+').map((col) => {
            const dayItems = allEvents.filter(
              (e) => e.lane === 'personal' && e.dayKey === col.key,
            );
            return (
              <div
                key={col.key}
                className={`rounded-2xl border p-3 ${
                  col.isToday
                    ? 'border-zinc-300 bg-zinc-50/90'
                    : 'border-zinc-200/70 bg-zinc-50/40'
                }`}
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-bold text-zinc-900">{col.label}</span>
                  <span className="text-[10.5px] font-medium text-zinc-500">{col.sub}</span>
                </div>
                <div className="space-y-2">{dayItems.map(renderEventBlock)}</div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 泳道 2：沧汀工程组样机与研发排班池 */}
      <div className="space-y-2.5 border-t border-zinc-100 pt-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-zinc-800">
          <Cpu className="h-3.5 w-3.5 text-zinc-500" />
          泳道 2 · 沧汀工程团队「汐眼 S2」样机 & 研发评估池
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {allEvents.filter((e) => e.lane === 'engineering').map(renderEventBlock)}
        </div>
      </div>
    </div>
  );
}
