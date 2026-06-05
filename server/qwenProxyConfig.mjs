export const QWEN_OMNI_MODELS = [
  'qwen3.5-omni-plus-2026-03-15',
  'qwen3.5-omni-plus-realtime',
  'qwen3.5-omni-flash',
  'qwen3.5-omni-plus-realtime-2026-03-15',
  'qwen3.5-omni-flash-realtime-2026-03-15',
  'qwen3.5-omni-flash-realtime',
  'qwen3.5-omni-plus',
  'qwen3.5-omni-flash-2026-03-15',
];

export const QWEN_REALTIME_MODELS = QWEN_OMNI_MODELS.filter((model) =>
  model.includes('realtime'),
);

const DASHSCOPE_REALTIME_URL = 'wss://dashscope.aliyuncs.com/api-ws/v1/realtime';

export function isAllowedRealtimeModel(model) {
  return QWEN_REALTIME_MODELS.includes(model);
}

export function buildDashScopeRealtimeUrl(model) {
  if (!isAllowedRealtimeModel(model)) {
    throw new Error(`Unsupported realtime Qwen model: ${model}`);
  }

  return `${DASHSCOPE_REALTIME_URL}?model=${encodeURIComponent(model)}`;
}

export function assertQwenProxyConfig(env) {
  if (!env.DASHSCOPE_API_KEY) {
    throw new Error('DASHSCOPE_API_KEY is required to start the Qwen realtime proxy.');
  }
}
