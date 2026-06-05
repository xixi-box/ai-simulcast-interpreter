import { applyGlossary } from './glossary';
import type {
  CaptionMetrics,
  CaptionSegment,
  GlossaryTerm,
  SimulcastEvent,
} from './types';

export function upsertCaptionEvent(
  segments: CaptionSegment[],
  event: SimulcastEvent,
  glossary: GlossaryTerm[],
): CaptionSegment[] {
  const existingIndex = segments.findIndex((segment) => segment.id === event.id);
  const renderedTranslation = applyGlossary(event.translation, glossary);

  if (existingIndex === -1) {
    const next: CaptionSegment = {
      ...event,
      renderedTranslation,
      status: event.isFinal ? 'stable' : 'draft',
      history: [],
    };

    return [...segments, next].sort((a, b) => a.startsAtMs - b.startsAtMs);
  }

  const current = segments[existingIndex];
  if (event.revision <= current.revision) {
    return segments;
  }

  const next: CaptionSegment = {
    ...current,
    startsAtMs: event.startsAtMs,
    endsAtMs: event.endsAtMs,
    sourceText: event.sourceText,
    translation: event.translation,
    renderedTranslation,
    revision: event.revision,
    confidence: event.confidence,
    latencyMs: event.latencyMs,
    isFinal: event.isFinal,
    status: 'revised',
    reason: event.reason,
    history: [
      ...current.history,
      {
        revision: current.revision,
        sourceText: current.sourceText,
        translation: current.translation,
        reason: current.reason,
      },
    ],
  };

  return segments.map((segment, index) => (index === existingIndex ? next : segment));
}

export function rerenderCaptionsWithGlossary(
  segments: CaptionSegment[],
  glossary: GlossaryTerm[],
): CaptionSegment[] {
  return segments.map((segment) => ({
    ...segment,
    renderedTranslation: applyGlossary(segment.translation, glossary),
  }));
}

export function getCaptionMetrics(segments: CaptionSegment[]): CaptionMetrics {
  const totalSegments = segments.length;
  const revisedCount = segments.filter((segment) => segment.history.length > 0).length;
  const stableCount = segments.filter((segment) => segment.isFinal).length;
  const latencyTotal = segments.reduce((sum, segment) => sum + segment.latencyMs, 0);
  const totalChineseCharacters = segments.reduce(
    (sum, segment) => sum + countCjkCharacters(segment.renderedTranslation),
    0,
  );

  return {
    averageLatencyMs: totalSegments === 0 ? 0 : Math.round(latencyTotal / totalSegments),
    revisedCount,
    stableRatio: totalSegments === 0 ? 0 : Number((stableCount / totalSegments).toFixed(2)),
    totalSegments,
    totalChineseCharacters,
  };
}

function countCjkCharacters(text: string): number {
  return Array.from(text).filter((char) => /\p{Script=Han}/u.test(char)).length;
}
