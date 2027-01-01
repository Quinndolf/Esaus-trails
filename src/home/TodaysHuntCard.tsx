import { useEffect, useMemo } from 'react';
import { create } from 'zustand';
import type { GeoJSONSource, Map as MLMap } from 'maplibre-gl';
import { useEsau } from '../esau/ui/store';
import { useHour } from '../hour/store';
import { ensureGroundForView, viewGround } from '../hour/view';
import { gridCenter, type LngLat } from '../model/geo';
import type { HuntOutlook } from '../model/huntOutlook';
import { todaysHunt } from './todaysHunt';
import './home.css';

/** "Today's hunt" on or off. Off until asked, so the map stays clean. */
export const useTodaysHunt = create<{ on: boolean; set(on: boolean): void }>((set) => ({ on: false, set: (on) => set({ on }) }));

const SRC = 'todays-hunt';
const empty = { type: 'FeatureCollection' as const, features: [] };

/** Beds as points and routes as lines, for the map. */
export function huntFeatures(o: HuntOutlook) {
  return {
    type: 'FeatureCollection' as const,
    features: [
      ...o.beds.map((b) => ({ type: 'Feature' as const, properties: { kind: 'bed' }, geometry: { type: 'Point' as const, coordinates: b.lngLat } })),
      ...o.routes.map((r) => ({ type: 'Feature' as const, properties: { kind: 'route' }, geometry: { type: 'LineString' as const, coordinates: r.coordinates } })),
    ],
  };
}

function timeLabel(d: Date): string {
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

/** Deer only: where they bedded after last night's feeding and the walks back to bed this morning, read from the model. */
export function TodaysHuntCard({ map }: { map: MLMap | null }) {
  const species = useEsau((s) => s.species);
  const view = useEsau((s) => s.view);
  const { on, set } = useTodaysHunt();
  const conditions = useHour((s) => s.conditions);
  const movement = useHour((s) => s.movement);
  const grid = useHour((s) => s.grid);
  const status = useHour((s) => s.status);
  const error = useHour((s) => s.error);
  const deer = species === 'whitetail';

  const hunt = useMemo(() => {
    if (!on || !deer || !conditions || !movement || !grid) return null;
    const center: LngLat = view ? [(view.west + view.east) / 2, (view.south + view.north) / 2] : gridCenter(grid);
    try {
      return todaysHunt({ conditions, movement, now: new Date(), center, view });
    } catch {
      return null;
    }
  }, [on, deer, conditions, movement, grid, view?.west, view?.east, view?.south, view?.north]);

  // Draw on the map.
  useEffect(() => {
    if (!map) return;
    if (!map.getSource(SRC)) {
      map.addSource(SRC, { type: 'geojson', data: empty });
      map.addLayer({ id: `${SRC}-beds`, type: 'circle', source: SRC, filter: ['==', ['get', 'kind'], 'bed'],
        paint: { 'circle-radius': 22, 'circle-color': '#b07cff', 'circle-opacity': 0.55, 'circle-blur': 0.7, 'circle-stroke-width': 1.5, 'circle-stroke-color': '#ffffff' } });
      map.addLayer({ id: `${SRC}-routes`, type: 'line', source: SRC, filter: ['==', ['get', 'kind'], 'route'],
        layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 3, 'line-dasharray': [0.5, 2] } });
    }
    (map.getSource(SRC) as GeoJSONSource).setData(hunt ? huntFeatures(hunt.outlook) : empty);
  }, [map, hunt]);

  // Leaving deer closes it.
  useEffect(() => { if (!deer && on) set(false); }, [deer, on, set]);

  if (!deer) return null;
  const busy = status === 'loading';
  return (
    <>
      <button
        className={`pill-btn hunt-btn ${on ? 'is-on' : ''}`}
        data-testid="todays-hunt-btn"
        aria-pressed={on}
        disabled={!map || busy}
        onClick={async () => {
          if (on) return set(false);
          if (map) await ensureGroundForView(map);
          set(true);
        }}
      >
        {busy ? 'Reading the ground…' : "Today's hunt"}
      </button>
      {on && (
        <div className="spot-why hunt-card" role="dialog" aria-label="Today's hunt" data-testid="todays-hunt-card">
          <header>
            <h2>Today's hunt</h2>
            <button className="link-btn" data-testid="todays-hunt-close" onClick={() => set(false)}>Close</button>
          </header>
          {hunt ? (
            <dl>
              <div>
                <dt>{hunt.whenLabel}, {timeLabel(hunt.at)}</dt>
                <dd>{hunt.outlook.summary}</dd>
              </div>
              <div>
                <dt>On the map</dt>
                <dd><b style={{ color: '#b07cff' }}>Purple</b> is where they likely bedded last night. The <b>dotted lines</b> are the walks from food back to bed. Tap Analyze area for where to sit.</dd>
              </div>
              <div>
                <dt>How sure</dt>
                <dd>A prediction from food, terrain, wind and thermals. It is not a sighting.</dd>
              </div>
            </dl>
          ) : status === 'error' ? (
            <>
              <p className="hint" data-testid="todays-hunt-error">{error ?? "Couldn't read the ground."}</p>
              <button className="pill-btn" data-testid="todays-hunt-retry" disabled={!map} onClick={() => map && void useHour.getState().load(viewGround(map))}>
                Try again
              </button>
            </>
          ) : (
            <p className="hint">Reading the ground…</p>
          )}
        </div>
      )}
    </>
  );
}
