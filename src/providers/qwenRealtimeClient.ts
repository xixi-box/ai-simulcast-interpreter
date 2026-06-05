import { floatTo16BitPcmBase64 } from './audioEncoding';
import {
  buildAudioAppendEvent,
  buildLocalQwenProxyUrl,
  buildQwenRealtimeSessionUpdate,
  mapQwenRealtimeEventToCaption,
  type QwenCaptionUpdate,
  type QwenOmniModel,
} from './qwenOmni';
import type { GlossaryTerm } from '../domain/types';

interface QwenRealtimeClientOptions {
  model: QwenOmniModel;
  glossary: GlossaryTerm[];
  onCaption: (update: QwenCaptionUpdate) => void;
  onStatus: (status: string) => void;
  onError: (message: string) => void;
}

interface RunningClient {
  stop: () => void;
}

export async function startQwenRealtimeClient({
  model,
  glossary,
  onCaption,
  onStatus,
  onError,
}: QwenRealtimeClientOptions): Promise<RunningClient> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      channelCount: 1,
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  });

  const socket = new WebSocket(buildLocalQwenProxyUrl(model));
  const audioContext = new AudioContext({ sampleRate: 16000 });
  const source = audioContext.createMediaStreamSource(stream);
  const processor = audioContext.createScriptProcessor(4096, 1, 1);

  socket.addEventListener('open', () => {
    onStatus('Qwen Realtime 已连接，正在监听麦克风');
    socket.send(
      JSON.stringify(
        buildQwenRealtimeSessionUpdate({
          sourceLanguage: 'English',
          targetLanguage: 'Chinese',
          glossary,
        }),
      ),
    );
  });

  socket.addEventListener('message', (message) => {
    try {
      const payload = JSON.parse(String(message.data));
      const caption = mapQwenRealtimeEventToCaption(payload);
      if (caption) {
        onCaption(caption);
      }
    } catch (error) {
      onError(error instanceof Error ? error.message : '无法解析 Qwen 实时事件');
    }
  });

  socket.addEventListener('close', () => {
    onStatus('Qwen Realtime 已断开');
  });

  socket.addEventListener('error', () => {
    onError('Qwen Realtime WebSocket 连接失败，请检查代理和 DASHSCOPE_API_KEY。');
  });

  processor.onaudioprocess = (event) => {
    if (socket.readyState !== WebSocket.OPEN) {
      return;
    }

    const input = event.inputBuffer.getChannelData(0);
    socket.send(JSON.stringify(buildAudioAppendEvent(floatTo16BitPcmBase64(input))));
  };

  source.connect(processor);
  processor.connect(audioContext.destination);

  return {
    stop: () => {
      processor.disconnect();
      source.disconnect();
      stream.getTracks().forEach((track) => track.stop());
      void audioContext.close();

      if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) {
        socket.close();
      }
    },
  };
}
