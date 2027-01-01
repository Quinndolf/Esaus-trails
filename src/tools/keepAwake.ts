import { useEffect, useRef } from 'react';

const KEY = 'esau-keep-awake';

/** Screen-on during a hunt is on unless the hunter turns it off (it costs battery). Stored on this phone only. */
export function keepAwakePref(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setKeepAwakePref(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    /* ignore */
  }
}

interface Sentinel {
  released: boolean;
  release(): Promise<void>;
  addEventListener(type: 'release', fn: () => void): void;
}
interface WakeLockLike {
  request(type: 'screen'): Promise<Sentinel>;
}

/**
 * A web page can only follow GPS while the screen stays on and the page is in front. The free Wake Lock API keeps
 * the screen on during a hunt so the trail has no breaks. Phones drop the lock when the page is hidden, so it is
 * asked for again whenever the page comes back.
 */
export function createKeepAwake(wl: WakeLockLike | undefined) {
  let held: Sentinel | null = null;
  return {
    async update({ hunting, wanted, visible }: { hunting: boolean; wanted: boolean; visible: boolean }): Promise<void> {
      if (!hunting || !wanted) {
        const h = held;
        held = null;
        if (h && !h.released) await h.release().catch(() => {});
        return;
      }
      if (!visible || !wl) return;
      if (held && !held.released) return;
      try {
        const s = await wl.request('screen');
        s.addEventListener('release', () => {
          if (held === s) held = null;
        });
        held = s;
      } catch {
        /* battery saver or no permission: the hunt still records, with gaps */
      }
    },
  };
}

export function useKeepAwake(hunting: boolean, wanted: boolean, visible: boolean): void {
  const ref = useRef<ReturnType<typeof createKeepAwake>>();
  useEffect(() => {
    ref.current ??= createKeepAwake(typeof navigator !== 'undefined' ? (navigator as unknown as { wakeLock?: WakeLockLike }).wakeLock : undefined);
    void ref.current.update({ hunting, wanted, visible });
  }, [hunting, wanted, visible]);
}
