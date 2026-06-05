import { describe, expect, it } from 'vitest';
import {
  assertQwenProxyConfig,
  buildDashScopeRealtimeUrl,
  isAllowedRealtimeModel,
} from '../qwenProxyConfig.mjs';

describe('qwen proxy config', () => {
  it('accepts realtime models and rejects non-realtime models', () => {
    expect(isAllowedRealtimeModel('qwen3.5-omni-plus-realtime')).toBe(true);
    expect(isAllowedRealtimeModel('qwen3.5-omni-flash-realtime-2026-03-15')).toBe(true);
    expect(isAllowedRealtimeModel('qwen3.5-omni-plus')).toBe(false);
  });

  it('builds DashScope websocket target url', () => {
    expect(buildDashScopeRealtimeUrl('qwen3.5-omni-plus-realtime')).toBe(
      'wss://dashscope.aliyuncs.com/api-ws/v1/realtime?model=qwen3.5-omni-plus-realtime',
    );
  });

  it('requires a DashScope api key', () => {
    expect(() => assertQwenProxyConfig({ DASHSCOPE_API_KEY: '' })).toThrow('DASHSCOPE_API_KEY');
  });
});
