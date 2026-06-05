import type { CaptionSegment } from './types';

export function exportWebVtt(segments: CaptionSegment[]): string {
  const blocks = segments.map((segment, index) => {
    return [
      String(index + 1),
      `${formatTimestamp(segment.startsAtMs)} --> ${formatTimestamp(segment.endsAtMs)}`,
      segment.renderedTranslation,
      segment.sourceText,
    ].join('\n');
  });

  return ['WEBVTT', '', ...blocks].join('\n\n');
}

export function formatTimestamp(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const millis = ms % 1000;

  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}.${String(millis).padStart(3, '0')}`;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}
