import { describe, expect, it } from 'vitest';
import { upsertCaptionEvent, getCaptionMetrics } from '../captionEngine';
import { exportWebVtt, formatTimestamp } from '../exporters';
import type { GlossaryTerm, SimulcastEvent } from '../types';

const glossary: GlossaryTerm[] = [
  { id: '1', source: 'latency', target: '延迟' },
  { id: '2', source: 'RAG', target: '检索增强生成' },
];

const firstEvent: SimulcastEvent = {
  id: 'a',
  startsAtMs: 1000,
  endsAtMs: 3000,
  sourceText: 'Latency matters.',
  translation: 'latency 很重要。',
  revision: 1,
  confidence: 0.7,
  latencyMs: 500,
  isFinal: false,
};

describe('caption engine', () => {
  it('inserts draft captions and applies glossary terms', () => {
    const segments = upsertCaptionEvent([], firstEvent, glossary);

    expect(segments).toHaveLength(1);
    expect(segments[0].status).toBe('draft');
    expect(segments[0].renderedTranslation).toBe('延迟 很重要。');
  });

  it('keeps revision history when a later event corrects a segment', () => {
    const revisedEvent: SimulcastEvent = {
      ...firstEvent,
      translation: 'latency 是实时同传的关键指标。',
      revision: 2,
      confidence: 0.95,
      isFinal: true,
      reason: 'context resolved the phrase',
    };

    const segments = upsertCaptionEvent(
      upsertCaptionEvent([], firstEvent, glossary),
      revisedEvent,
      glossary,
    );

    expect(segments[0].status).toBe('revised');
    expect(segments[0].history).toHaveLength(1);
    expect(segments[0].renderedTranslation).toBe('延迟 是实时同传的关键指标。');
  });

  it('ignores stale revisions', () => {
    const segments = upsertCaptionEvent(
      upsertCaptionEvent([], { ...firstEvent, revision: 2 }, glossary),
      firstEvent,
      glossary,
    );

    expect(segments[0].revision).toBe(2);
  });

  it('calculates metrics and exports WebVTT', () => {
    const segments = upsertCaptionEvent([], { ...firstEvent, isFinal: true }, glossary);
    const metrics = getCaptionMetrics(segments);
    const vtt = exportWebVtt(segments);

    expect(metrics.totalSegments).toBe(1);
    expect(metrics.stableRatio).toBe(1);
    expect(formatTimestamp(3723123)).toBe('01:02:03.123');
    expect(vtt).toContain('WEBVTT');
    expect(vtt).toContain('00:00:01.000 --> 00:00:03.000');
  });
});
