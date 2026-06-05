import type { GlossaryTerm, SimulcastEvent } from '../domain/types';

export const QWEN_OMNI_MODELS = [
  'qwen3.5-omni-plus-2026-03-15',
  'qwen3.5-omni-plus-realtime',
  'qwen3.5-omni-flash',
  'qwen3.5-omni-plus-realtime-2026-03-15',
  'qwen3.5-omni-flash-realtime-2026-03-15',
  'qwen3.5-omni-flash-realtime',
  'qwen3.5-omni-plus',
  'qwen3.5-omni-flash-2026-03-15',
] as const;

export type QwenOmniModel = (typeof QWEN_OMNI_MODELS)[number];

export const QWEN_REALTIME_MODELS = QWEN_OMNI_MODELS.filter((model) =>
  model.includes('realtime'),
) as QwenOmniModel[];

export interface QwenModelOption {
  model: QwenOmniModel;
  supportsRealtime: boolean;
  disabledReason?: string;
}

const DASHSCOPE_REALTIME_URL = 'wss://dashscope.aliyuncs.com/api-ws/v1/realtime';

interface SessionUpdateOptions {
  sourceLanguage: string;
  targetLanguage: string;
  glossary: GlossaryTerm[];
}

interface QwenRealtimeEvent {
  type?: string;
  item_id?: string;
  response_id?: string;
  text?: string;
  stash?: string;
  delta?: string;
  transcript?: string;
  error?: {
    message?: string;
  };
}

export interface QwenCaptionUpdate {
  id: string;
  sourceText?: string;
  translation?: string;
  isFinal: boolean;
  reason?: string;
}

export function buildQwenRealtimeUrl(model: string): string {
  assertRealtimeModel(model);
  return `${DASHSCOPE_REALTIME_URL}?model=${encodeURIComponent(model)}`;
}

export function buildLocalQwenProxyUrl(model: string): string {
  assertRealtimeModel(model);
  const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
  const host = import.meta.env.VITE_QWEN_PROXY_HOST || `${window.location.hostname}:8787`;
  return `${protocol}://${host}/qwen/realtime?model=${encodeURIComponent(model)}`;
}

export function buildQwenRealtimeSessionUpdate(options: SessionUpdateOptions) {
  return {
    type: 'session.update',
    event_id: createEventId('session'),
    session: {
      modalities: ['text'],
      input_audio_format: 'pcm',
      instructions: buildTranslationInstructions(options),
      turn_detection: {
        type: 'server_vad',
        threshold: 0.45,
        silence_duration_ms: 700,
        create_response: true,
        interrupt_response: true,
      },
      temperature: 0.2,
    },
  };
}

export function buildAudioAppendEvent(audioBase64: string) {
  return {
    type: 'input_audio_buffer.append',
    event_id: createEventId('audio'),
    audio: audioBase64,
  };
}

export function mapQwenRealtimeEventToCaption(
  event: QwenRealtimeEvent,
): QwenCaptionUpdate | null {
  const id = event.item_id ?? event.response_id ?? createEventId('qwen');

  if (event.type === 'conversation.item.input_audio_transcription.delta') {
    return {
      id,
      sourceText: `${event.text ?? ''}${event.stash ?? ''}`.trim(),
      isFinal: false,
    };
  }

  if (event.type === 'conversation.item.input_audio_transcription.completed') {
    return {
      id,
      sourceText: event.transcript ?? '',
      isFinal: true,
    };
  }

  if (event.type === 'response.text.delta' || event.type === 'response.audio_transcript.delta') {
    return {
      id,
      translation: event.delta ?? '',
      isFinal: false,
    };
  }

  if (event.type === 'response.text.done' || event.type === 'response.audio_transcript.done') {
    return {
      id,
      translation: event.text ?? event.transcript ?? '',
      isFinal: true,
      reason: 'Qwen Omni 返回最终文本，覆盖前序流式草稿。',
    };
  }

  if (event.type === 'error') {
    return {
      id,
      translation: `Qwen 错误：${event.error?.message ?? '未知错误'}`,
      isFinal: true,
    };
  }

  return null;
}

export function isRealtimeQwenModel(model: string): model is QwenOmniModel {
  return QWEN_REALTIME_MODELS.includes(model as QwenOmniModel);
}

export function getQwenModelOptions(): QwenModelOption[] {
  return QWEN_OMNI_MODELS.map((model) => {
    const supportsRealtime = isRealtimeQwenModel(model);

    return {
      model,
      supportsRealtime,
      disabledReason: supportsRealtime
        ? undefined
        : '该模型不是 realtime 版本，不用于麦克风实时流。',
    };
  });
}

function assertRealtimeModel(model: string): asserts model is QwenOmniModel {
  if (!isRealtimeQwenModel(model)) {
    throw new Error(`Unsupported Qwen model for realtime audio: ${model}`);
  }
}

function buildTranslationInstructions({
  sourceLanguage,
  targetLanguage,
  glossary,
}: SessionUpdateOptions): string {
  const glossaryLines = glossary
    .map((term) => `${term.source} => ${term.target}`)
    .join('\n');

  return [
    `You are a realtime simultaneous interpreter.`,
    `Transcribe ${sourceLanguage} speech and translate it into ${targetLanguage} subtitles.`,
    `Return concise subtitle-style ${targetLanguage} text only.`,
    `If later context changes the meaning, revise the previous sentence naturally.`,
    `Preserve technical terms with this glossary:`,
    glossaryLines || 'No glossary terms.',
  ].join('\n');
}

function createEventId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}
