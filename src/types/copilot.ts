export type SourceType = 'card' | 'transcript' | 'memo' | 'wechat';

export interface EvidenceRef {
  id: string;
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

export interface TranscriptSegment {
  id: string;
  timestamp: string;
  rawSpeaker: '发言人A' | '发言人B' | '发言人C' | '发言人D';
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
  threadId: 'qiu' | 'he';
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
  id: 'qiu' | 'he';
  contactName: string;
  contactRole: string;
  dateLabel: string;
  messages: WeChatMessage[];
}

export interface ReconciliationInsight {
  id: string;
  severity: 'critical' | 'warning' | 'info';
  badge: string;
  title: string;
  preVisitAssumption?: string;
  verifiedReality: string;
  actionGuidance: string;
  evidences: EvidenceRef[];
}

export type ScopeStrategy = 'split_and_hold_clearing' | 'bundle_tentative';
export type CrmAmountStrategy = 'deflate_to_pending' | 'keep_16w_with_warning';
export type CrossProjectStrategy = 'split_to_ct26110' | 'keep_in_current';

export interface DecisionState {
  scopeStrategy: ScopeStrategy;
  crmAmountStrategy: CrmAmountStrategy;
  crossProjectStrategy: CrossProjectStrategy;
   decisionsConfirmed: boolean;
}

export type OutputTabKey = 'qiu' | 'he' | 'internal' | 'crm';

export interface GuardrailRuleResult {
  ruleId: string;
  title: string;
  passed: boolean;
  severity: 'block' | 'warn';
  matchedTerms: string[];
  rationale: string;
  evidence: EvidenceRef;
}

export interface LandminePreset {
  id: string;
  label: string;
  injectedText: string;
  description: string;
}

export interface CrmFieldDiff {
  field: string;
  before: string;
  after: string;
  changeType: 'corrected' | 'added' | 'unchanged';
  reason: string;
  evidence?: EvidenceRef;
}
