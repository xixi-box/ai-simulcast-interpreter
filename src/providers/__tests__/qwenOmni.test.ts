import { describe, expect, it } from 'vitest';
import {
  QWEN_OMNI_MODELS,
  buildQwenRealtimeSessionUpdate,
  buildQwenRealtimeUrl,
  getQwenModelOptions,
  mapQwenRealtimeEventToCaption,
} from '../qwenOmni';

describe('qwen omni provider', () => {
  it('allows the Qwen3.5 Omni models requested for the project', () => {
    expect(QWEN_OMNI_MODELS).toHaveLength(8);
    expect(QWEN_OMNI_MODELS).toContain('qwen3.5-omni-plus-realtime');
    expect(QWEN_OMNI_MODELS).toContain('qwen3.5-omni-flash-realtime-2026-03-15');
    expect(QWEN_OMNI_MODELS).toContain('qwen3.5-omni-plus-2026-03-15');
  });

  it('exposes all requested models while marking realtime capability', () => {
    const options = getQwenModelOptions();

    expect(options).toHaveLength(8);
    expect(options.filter((option) => option.supportsRealtime)).toHaveLength(4);
    expect(options.find((option) => option.model === 'qwen3.5-omni-plus')).toMatchObject({
      supportsRealtime: false,
      disabledReason: '该模型不是 realtime 版本，不用于麦克风实时流。',
    });
  });

  it('builds a DashScope realtime websocket url with model validation', () => {
    expect(buildQwenRealtimeUrl('qwen3.5-omni-plus-realtime')).toBe(
      'wss://dashscope.aliyuncs.com/api-ws/v1/realtime?model=qwen3.5-omni-plus-realtime',
    );

    expect(() => buildQwenRealtimeUrl('qwen3.5-unknown')).toThrow('Unsupported Qwen model');
  });

  it('creates a text-only realtime session update for translation subtitles', () => {
    const event = buildQwenRealtimeSessionUpdate({
      sourceLanguage: 'English',
      targetLanguage: 'Chinese',
      glossary: [
        { id: 'latency', source: 'latency', target: '延迟' },
        { id: 'rag', source: 'RAG', target: '检索增强生成' },
      ],
    });

    expect(event.type).toBe('session.update');
    expect(event.session.modalities).toEqual(['text']);
    expect(event.session.input_audio_format).toBe('pcm');
    expect(event.session.turn_detection.type).toBe('server_vad');
    expect(event.session.instructions).toContain('English');
    expect(event.session.instructions).toContain('Chinese');
    expect(event.session.instructions).toContain('latency => 延迟');
  });

  it('maps qwen transcription and response events into caption-like updates', () => {
    expect(
      mapQwenRealtimeEventToCaption({
        type: 'conversation.item.input_audio_transcription.delta',
        item_id: 'item-a',
        text: 'The first challenge is ',
        stash: 'latency',
      }),
    ).toMatchObject({
      id: 'item-a',
      sourceText: 'The first challenge is latency',
      isFinal: false,
    });

    expect(
      mapQwenRealtimeEventToCaption({
        type: 'response.audio_transcript.delta',
        item_id: 'item-a',
        delta: '第一个挑战是延迟。',
      }),
    ).toMatchObject({
      id: 'item-a',
      translation: '第一个挑战是延迟。',
      isFinal: false,
    });
  });
});
