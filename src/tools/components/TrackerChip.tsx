import { useEffect, useState } from 'react';
import { formatDistance, formatDuration } from '../../map/geo';
import { usePageVisible } from '../../map/usePageVisible';
import { keepAwakePref, setKeepAwakePref, useKeepAwake } from '../keepAwake';
import { useTools } from '../store';

/** Shows while a hunt is running: elapsed time, distance and a stop button. */
export function TrackerChip() {
  const recording = useTools((s) => s.recording);
  const stopTrack = useTools((s) => s.stopTrack);
  const [, tick] = useState(0);
  const [awake, setAwake] = useState(keepAwakePref);
  const visible = usePageVisible();
  useKeepAwake(!!recording, awake, visible);

  useEffect(() => {
    if (!recording) return;
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [recording]);

  if (!recording) return null;
  return (
    <div className="tracker-chip" data-testid="tracker">
      <span className="rec-dot" />
      <span>{formatDuration(Date.now() - recording.startedAt)}</span>
      <span>{formatDistance(recording.distance)}</span>
      <button
        className="text-btn"
        data-testid="keep-awake"
        aria-pressed={awake}
        title="Keeps the screen on so the trail has no breaks. Uses more battery."
        onClick={() => {
          setAwake(!awake);
          setKeepAwakePref(!awake);
        }}
      >
        {awake ? 'Screen on' : 'Screen off'}
      </button>
      <button className="text-btn" onClick={() => void stopTrack()}>
        End hunt
      </button>
    </div>
  );
}
