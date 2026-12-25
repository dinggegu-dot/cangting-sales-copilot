export type ProjectCaseId = 'sceneC' | 'sceneB' | 'sceneA';
export type SourceType = 'card' | 'transcript' | 'memo' | 'wechat';
export type ActionItemId =
  | 'relay-yan'
  | 'c-qiu'
  | 'c-he'
  | 'c-internal'
  | 'b-sample'
  | 'b-he-quote'
  | 'a-wei'
  | 'a-tang'
  | 'a-zhou';

export type TriageTier = 'fire_first' | 'quick_win' | 'redline_core' | 'waiting_unlock';

export interface DynamicRedlineSpec {
  ruleId: string;
  title: string;
  forbiddenKeywords: string[];
  forbidAnyPrice?: boolean;
  severity: 'block' | 'warn';
  rationale: string;
  sourceQuote: string;
}

export interface FreeformTriageTask {
  id: string;
  createdAt: string;
  engineUsed: 'deepseek_live' | 'local_compiler';
  rawInput: string;
  clientTitle: string;
  recipientBadge: string;
  title: string;
  deadline: string;
  triageTier: TriageTier;
  whyRankedHere: string;
  reconciliationNote: string;
  internalBlockerNote?: string | null;
  requiresPriceSlot: boolean;
  verifiedPriceWan: string;
  draft: string;
  initialDraft: string;
  dynamicRedlines: DynamicRedlineSpec[];
  landmines: LandmineChip[];
  completed: boolean;
  calendarEvent?: SwimlaneEvent;
}

export type CanvasTab = 'deliverable' | 'calendar' | 'dossier';

export interface EvidenceRef {
  id: string;
  caseId: ProjectCaseId;
  source: SourceType;
  targetId: string;
  label: string;
  quote: string;
}

export interface ProjectCardField {
  id: string;
  label: string;
  value: string;
  isDisputed?: boolean;
  disputeHint?: string;
}

export interface TranscriptCorrection {
  raw: string;
  corrected: string;
  reason: string;
}

export interface SpeakerProfile {
  raw: string;
  name: string;
  role: string;
  tone: 'amber' | 'sky' | 'emerald' | 'violet';
}

export interface TranscriptSegment {
  id: string;
  timestamp: string;
  rawSpeaker: string;
  resolvedSpeaker: string;
  resolvedRole: string;
  speakerTone: 'amber' | 'sky' | 'emerald' | 'violet';
  rawText: string;
  resolvedNote?: string;
  corrections?: TranscriptCorrection[];
}

export interface MemoItem {
  id: string;
  lineNo: number;
  text: string;
  status: 'action_required' | 'risk_gap' | 'answered_later';
  statusLabel: string;
  aiNote: string;
}

export interface WeChatMessage {
  id: string;
  threadId: string;
  time: string;
  sender: string;
  isSelf: boolean;
  text: string;
  tag?: {
    text: string;
    tone: 'warning' | 'info' | 'cross';
  };
}

export interface WeChatThread {
  id: string;
  contactName: string;
  contactRole: string;
  dateLabel: string;
  messages: WeChatMessage[];
}

export interface ExcelPreviewTable {
  fileName: string;
  caption: string;
  headers: string[];
  rows: string[][];
}

export interface ReconciliationPoint {
  id: string;
  tag: string;
  tone: 'critical' | 'warning' | 'info';
  oldBelief: string;
  realFact: string;
  evidences: EvidenceRef[];
}

export interface CrmDiffItem {
  field: string;
  before: string;
  after: string;
  tag: '纠偏' | '新增';
  evidence?: EvidenceRef;
}

export interface GuardrailRuleResult {
  ruleId: string;
  title: string;
  passed: boolean;
  severity: 'block' | 'warn';
  matchedTerms: string[];
  rationale: string;
  evidence: EvidenceRef;
}

export interface LandmineChip {
  id: string;
  label: string;
  injectedText: string;
}

export interface ScheduleItem {
  id: string;
  caseId: ProjectCaseId;
  projectCode: string;
  projectShort: string;
  dateTimeLabel: string;
  category: 'trip_saved' | 'reply_deadline' | 'engineering_dispatch' | 'cross_urgent';
  badge: string;
  title: string;
  detail: string;
  evidence: EvidenceRef;
  defaultConfirmed?: boolean;
  actionButtonLabel?: string;
}

export type CalendarDayKey = '12/18' | '12/22' | '12/23' | '12/24' | '12/25' | '12/28+';

export interface SwimlaneEvent {
  id: string;
  dayKey: CalendarDayKey;
  lane: 'personal' | 'engineering';
  timeSlot: string;
  title: string;
  subtitle: string;
  status: 'freed' | 'deadline' | 'active' | 'dispatch' | 'custom_added';
  projectShort: string;
  caseId?: ProjectCaseId;
  evidence?: EvidenceRef;
  targetActionId?: ActionItemId;
  scheduleConfirmId?: string;
}

export interface LiveContextMutations {
  reservoirDepthMeters: string | null;
  bridgeSonarConfirmed: boolean;
  bridgeThuInspectionAdded: boolean;
  labExactDateConfirmed: string | null;
  customEvents: SwimlaneEvent[];
}

export interface BreakingSignalPreset {
  id: string;
  badge: string;
  title: string;
  rawMessage: string;
}

export interface BridgeSampleRow {
  bridgeName: string;
  pierNo: string;
  orientation: string;
  captureTime: string;
  rawFileName: string;
  videoTimestamp: string;
  fieldNote: string;
}

export interface BridgeSampleConfig {
  orientationMode: 'portrait_clipped' | 'landscape_fixed';
  hideCompanyLogo: boolean;
  showSampleWatermark: boolean;
  includeDefectGradeConclusion: boolean;
}

export interface PacketAttachmentSummary {
  icon: 'audio' | 'memo' | 'wechat' | 'excel' | 'card';
  title: string;
  meta: string;
  sourceTab: SourceType;
}

export interface ProjectCaseBundle {
  caseId: ProjectCaseId;
  projectCode: string;
  shortTitle: string;
  fullTitle: string;
  clientLabel: string;
  visitDateLabel: string;
  packetTraySubtitle: string;
  avatarEmoji: string;
  packetAttachments: PacketAttachmentSummary[];
  processingSteps: string[];
  assistantSummaryLine: string;
  originalCardSavedAt: string;
  originalCardFields: ProjectCardField[];
  transcriptHeader: string;
  transcriptEnvNote?: string;
  speakers: SpeakerProfile[];
  transcriptSegments: TranscriptSegment[];
  memos: MemoItem[];
  wechatThreads: WeChatThread[];
  excelAttachment?: ExcelPreviewTable;
  reconciliationPoints: ReconciliationPoint[];
  quickPrompts: string[];
}

export type TimelineEvent =
  | {
      id: string;
      kind: 'packet_dropped';
      caseId: ProjectCaseId;
      timestamp: string;
    }
  | {
      id: string;
      kind: 'assistant_processed';
      caseId: ProjectCaseId;
      timestamp: string;
    }
  | {
      id: string;
      kind: 'user_question';
      text: string;
      timestamp: string;
    }
  | {
      id: 'welcome' | string;
      kind: 'assistant_answer';
      text: string;
      timestamp: string;
      mutationsApplied?: string[];
      evidences?: EvidenceRef[];
      suggestDropCaseId?: ProjectCaseId;
      openCanvasTab?: CanvasTab;
      openActionId?: ActionItemId;
    };
