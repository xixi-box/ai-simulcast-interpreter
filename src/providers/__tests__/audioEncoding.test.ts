import { describe, expect, it } from 'vitest';
import { floatTo16BitPcmBase64, mergeFloat32Chunks } from '../audioEncoding';

describe('audio encoding', () => {
  it('merges float chunks before encoding', () => {
    const merged = mergeFloat32Chunks([new Float32Array([0.1, 0.2]), new Float32Array([-0.3])]);

    expect(Array.from(merged)).toEqual([
      expect.closeTo(0.1),
      expect.closeTo(0.2),
      expect.closeTo(-0.3),
    ]);
  });

  it('encodes float audio samples as 16-bit pcm base64', () => {
    const encoded = floatTo16BitPcmBase64(new Float32Array([-1, 0, 1]));
    const bytes = Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0));
    const view = new DataView(bytes.buffer);

    expect(view.getInt16(0, true)).toBe(-32768);
    expect(view.getInt16(2, true)).toBe(0);
    expect(view.getInt16(4, true)).toBe(32767);
  });
});
