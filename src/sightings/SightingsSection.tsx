import { useMemo, useState } from 'react';
import type { Map as MLMap } from 'maplibre-gl';
import { useHour } from '../hour/store';
import { makeSighting, sightingInsight, type SightingKind } from './model';
import { useSightings } from './store';

const KINDS: { id: SightingKind; label: string }[] = [
  { id: 'buck', label: 'Buck' },
  { id: 'doe', label: 'Doe' },
  { id: 'fawn', label: 'Fawn' },
  { id: 'deer', label: 'Deer' },
];

const when = (at: number) => new Date(at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/**
 * Deer you saw, logged by hand. It lives on this phone only, and it reads back your own pattern (busiest
 * hours, wind, hot spots) and, together with your marks, nudges the deer model close by; the hunt card says when it did.
 */
export function SightingsSection({ map }: { map: MLMap | null }) {
  const sightings = useSightings((s) => s.sightings);
  const add = useSightings((s) => s.add);
  const remove = useSightings((s) => s.remove);
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<SightingKind>('deer');
  const [count, setCount] = useState(1);
  const [note, setNote] = useState('');
  const insight = useMemo(() => sightingInsight(sightings), [sightings]);

  const save = () => {
    if (!map) return;
    const c = map.getCenter();
    const now = new Date();
    let weather: { windFromDeg?: number | null; tempF?: number | null } | undefined;
    try {
      const w = useHour.getState().conditions?.at(now).weather;
      if (w) weather = { windFromDeg: w.windFrom, tempF: w.tempF };
    } catch {
      weather = undefined;
    }
    add(makeSighting({ at: now, lngLat: [c.lng, c.lat], kind, count, note: note.trim() || undefined, weather }));
    setOpen(false);
    setNote('');
    setCount(1);
    setKind('deer');
  };

  return (
    <section className="sightings" data-testid="sightings">
      <h3 className="sheet-section">Deer you've seen</h3>
      {sightings.length > 0 && (
        <div className="hint" data-testid="sightings-insight">
          {insight.lines.map((l) => (
            <div key={l}>{l}</div>
          ))}
        </div>
      )}
      {open ? (
        <div className="sighting-form" data-testid="sighting-form">
          <div className="mark-chips" role="group" aria-label="What you saw">
            {KINDS.map((k) => (
              <button key={k.id} className={`mark-chip ${kind === k.id ? 'is-active' : ''}`} aria-pressed={kind === k.id} data-testid={`sighting-kind-${k.id}`} onClick={() => setKind(k.id)}>
                {k.label}
              </button>
            ))}
          </div>
          <label className="sighting-count">
            How many
            <button className="icon-btn" aria-label="Fewer" onClick={() => setCount(Math.max(1, count - 1))}>−</button>
            <strong data-testid="sighting-count">{count}</strong>
            <button className="icon-btn" aria-label="More" onClick={() => setCount(count + 1)}>+</button>
          </label>
          <input className="text-input" placeholder="Note (optional)" aria-label="Note" value={note} onChange={(e) => setNote(e.target.value)} />
          <p className="hint">Logged for right now, at the middle of the map. Wind and temperature are filled in for you.</p>
          <button className="primary-btn" data-testid="sighting-save" disabled={!map} onClick={save}>Save sighting</button>
          <button className="text-btn" onClick={() => setOpen(false)}>Cancel</button>
        </div>
      ) : (
        <button className="primary-btn" data-testid="sighting-add" onClick={() => setOpen(true)}>Log a deer I saw</button>
      )}
      <ul className="area-list">
        {sightings.slice(0, 20).map((s) => (
          <li key={s.id} className="area-row" data-testid="sighting-row">
            <div className="area-main">
              <strong>{s.count > 1 ? `${s.count} ` : ''}{s.kind === 'sign' ? `Sign${s.sign ? `: ${s.sign}` : ''}` : s.kind}</strong>
              <span>{when(s.at)}{s.note ? ` · ${s.note}` : ''}</span>
            </div>
            <button className="icon-btn" aria-label="Delete sighting" onClick={() => remove(s.id)}>✕</button>
          </li>
        ))}
      </ul>
      {!sightings.length && <p className="hint">Log the deer you see. After 5 sightings I can read back your own pattern. It stays on this phone. Your sightings and marks nudge the predicted beds and trails close to them, and the Today's hunt card tells you when they did.</p>}
    </section>
  );
}
