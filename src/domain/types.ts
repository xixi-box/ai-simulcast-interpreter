export type InterpreterMode = 'low-latency' | 'balanced';

export type SegmentStatus = 'draft' | 'stable' | 'revised';

export interface GlossaryTerm {
  id: string;
  source: string;
  target: string;
  note?: string;
}

export interface SimulcastEvent {
  id: string;
  startsAtMs: number;
  endsAtMs: number;
  sourceText: string;
  translation: string;
  revision: number;
  confidence: number;
  latencyMs: number;
  isFinal: boolean;
  reason?: string;
}

export interface CaptionSegment {
  id: string;
  startsAtMs: number;
  endsAtMs: number;
  sourceText: string;
  translation: string;
  renderedTranslation: string;
  revision: number;
  confidence: number;
  latencyMs: number;
  status: SegmentStatus;
  isFinal: boolean;
  reason?: string;
  history: CaptionRevision[];
}

export interface CaptionRevision {
  revision: number;
  sourceText: string;
  translation: string;
  reason?: string;
}

export interface CaptionMetrics {
  averageLatencyMs: number;
  revisedCount: number;
  stableRatio: number;
  totalSegments: number;
  totalChineseCharacters: number;
}

export interface SessionSummary {
  title: string;
  bulletPoints: string[];
  keywords: string[];
  metrics: CaptionMetrics;
}
