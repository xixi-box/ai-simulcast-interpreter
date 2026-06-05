import { getCaptionMetrics } from './captionEngine';
import type { CaptionSegment, SessionSummary } from './types';

export function createSessionSummary(segments: CaptionSegment[]): SessionSummary {
  const metrics = getCaptionMetrics(segments);
  const hasRevision = metrics.revisedCount > 0;
  const technicalKeywords = collectKeywords(segments);

  return {
    title: '技术分享同传复盘',
    bulletPoints: [
      `本次同传共产生 ${metrics.totalSegments} 条字幕，平均延迟 ${metrics.averageLatencyMs} ms。`,
      hasRevision
        ? `系统自动修正了 ${metrics.revisedCount} 条字幕，降低了早期识别和翻译误差。`
        : '本次演示没有触发字幕修正。',
      `稳定字幕比例为 ${Math.round(metrics.stableRatio * 100)}%，适合会后整理和字幕导出。`,
    ],
    keywords: technicalKeywords,
    metrics,
  };
}

function collectKeywords(segments: CaptionSegment[]): string[] {
  const text = segments.map((segment) => segment.sourceText).join(' ').toLowerCase();
  const candidates = [
    ['RAG', 'rag'],
    ['Latency', 'latency'],
    ['Kubernetes', 'kubernetes'],
    ['Vector Database', 'vector database'],
    ['Streaming', 'streaming'],
  ] as const;

  return candidates
    .filter(([, needle]) => text.includes(needle))
    .map(([label]) => label);
}
