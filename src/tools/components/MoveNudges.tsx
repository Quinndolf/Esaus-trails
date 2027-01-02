import { useEffect, useState } from 'react';
import { nearestHour, useEsau } from '../../esau/ui/store';
import { samplesBetween, windAt } from '../../journal/windLog';
import { verdictWords } from '../../esau/ui/VerdictCard';
import { sunTimes } from '../../model/sun';
import { moveNudges, sitStartedAt, type MoveNudge } from '../moveNudge';
import { useTools } from '../store';

/** Re-checks once a minute while a hunt runs. Reads the weather Esau already has; fetches nothing. */
function useNudges(): { sitStart: number | null; nudges: MoveNudge[] } {
  const recording = useTools((s) => s.recording);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!recording) return;
    const id = setInterval(() => tick((n) => n + 1), 60_000);
    return () => clearInterval(id);
  }, [!!recording]);
  if (!recording) return { sitStart: null, nudges: [] };
  const now = Date.now();
  const last = recording.points[recording.points.length - 1];
  const sitStart = sitStartedAt(recording.points) ?? recording.startedAt;
  const grid = useEsau.getState().grid;
  const windNow = grid?.weather.hours[nearestHour(grid, new Date(now))]?.windFrom ?? null;
  const windThen = windAt(samplesBetween(recording.startedAt - 3600e3, now), sitStart)?.fromDeg ?? null;
  const v = useEsau.getState().analysis?.verdict;
  const spotCall = v && v.of === 'hunter' && !v.stay ? { pct: v.pct, detail: verdictWords(v).detail } : null;
  const [lng, lat] = last?.lngLat ?? [NaN, NaN];
  const sun = last ? sunTimes(new Date(now), lat, lng) : null;
  return {
    sitStart,
    nudges: moveNudges({ now, sitStart, windThen, windNow, sunrise: sun?.sunrise?.getTime() ?? null, sunset: sun?.sunset?.getTime() ?? null, spotCall }),
  };
}

/** "Time to move" notes on the map during a hunt. Tap one away and it stays away for this sit. */
export function MoveNudges() {
  const { sitStart, nudges } = useNudges();
  const [gone, setGone] = useState<string[]>([]);
  const shown = nudges.filter((n) => !gone.includes(`${n.id}@${sitStart}`));
  if (!shown.length) return null;
  return (
    <div className="nudge-stack" data-testid="move-nudges">
      {shown.map((n) => (
        <button key={n.id} className="advisory" onClick={() => setGone([...gone, `${n.id}@${sitStart}`])} aria-label={`${n.title}. Tap to dismiss.`}>
          <strong>{n.title}</strong>
          <span>{n.detail}</span>
        </button>
      ))}
    </div>
  );
}
