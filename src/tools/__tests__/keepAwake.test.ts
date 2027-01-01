// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createKeepAwake, keepAwakePref, setKeepAwakePref } from '../keepAwake';

function fakeWakeLock() {
  const sentinels: { released: boolean; release: () => Promise<void>; addEventListener: (e: string, f: () => void) => void; fire: () => void }[] = [];
  const request = vi.fn(async () => {
    let onRelease = () => {};
    const s = {
      released: false,
      release: async () => {
        s.released = true;
        onRelease();
      },
      addEventListener: (_: string, f: () => void) => (onRelease = f),
      fire: () => {
        s.released = true;
        onRelease();
      },
    };
    sentinels.push(s);
    return s;
  });
  return { request, sentinels };
}

beforeEach(() => localStorage.clear());

describe('keep the screen awake during a hunt', () => {
  it('is on by default and remembers being turned off', () => {
    expect(keepAwakePref()).toBe(true);
    setKeepAwakePref(false);
    expect(keepAwakePref()).toBe(false);
  });

  it('asks for the screen lock while hunting and lets go when the hunt ends', async () => {
    const wl = fakeWakeLock();
    const k = createKeepAwake(wl);
    await k.update({ hunting: true, wanted: true, visible: true });
    expect(wl.request).toHaveBeenCalledTimes(1);
    await k.update({ hunting: false, wanted: true, visible: true });
    expect(wl.sentinels[0].released).toBe(true);
  });

  it('does nothing when the hunter turned it off', async () => {
    const wl = fakeWakeLock();
    const k = createKeepAwake(wl);
    await k.update({ hunting: true, wanted: false, visible: true });
    expect(wl.request).not.toHaveBeenCalled();
  });

  it('asks again when the app comes back to the front (phones drop the lock when hidden)', async () => {
    const wl = fakeWakeLock();
    const k = createKeepAwake(wl);
    await k.update({ hunting: true, wanted: true, visible: true });
    wl.sentinels[0].fire(); // phone released it
    await k.update({ hunting: true, wanted: true, visible: false });
    await k.update({ hunting: true, wanted: true, visible: true });
    expect(wl.request).toHaveBeenCalledTimes(2);
  });

  it('does not stack requests while one is held', async () => {
    const wl = fakeWakeLock();
    const k = createKeepAwake(wl);
    await k.update({ hunting: true, wanted: true, visible: true });
    await k.update({ hunting: true, wanted: true, visible: true });
    expect(wl.request).toHaveBeenCalledTimes(1);
  });

  it('copes with a phone that has no wake lock or refuses it', async () => {
    await expect(createKeepAwake(undefined).update({ hunting: true, wanted: true, visible: true })).resolves.toBeUndefined();
    const refusing = { request: vi.fn(async () => { throw new Error('denied'); }) };
    await expect(createKeepAwake(refusing as never).update({ hunting: true, wanted: true, visible: true })).resolves.toBeUndefined();
  });
});
