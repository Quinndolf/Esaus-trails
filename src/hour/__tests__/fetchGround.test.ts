import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchGround, GROUND_TIMEOUT_MS } from '../ground';

const box = { west: -85.5, south: 37.5, east: -85.49, north: 37.51 };

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('fetchGround', () => {
  it('gives up with a plain message when the server never answers', async () => {
    vi.useFakeTimers();
    // A request that hangs until it is aborted, like a stalled phone connection.
    vi.stubGlobal('fetch', (_u: string, init?: RequestInit) => new Promise((_res, rej) => {
      init?.signal?.addEventListener('abort', () => rej(init.signal!.reason ?? new Error('aborted')));
    }));
    const p = fetchGround(box);
    const out = expect(p).rejects.toThrow(/too long/i);
    await vi.advanceTimersByTimeAsync(GROUND_TIMEOUT_MS + 100);
    await out;
  });

  it('still stops when the caller aborts', async () => {
    vi.stubGlobal('fetch', (_u: string, init?: RequestInit) => new Promise((_res, rej) => {
      init?.signal?.addEventListener('abort', () => rej(new DOMException('x', 'AbortError')));
    }));
    const ac = new AbortController();
    const p = fetchGround(box, { signal: ac.signal });
    ac.abort();
    await expect(p).rejects.toMatchObject({ name: 'AbortError' });
  });
});
