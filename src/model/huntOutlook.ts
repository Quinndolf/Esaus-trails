import { insideBounds, type Bounds, type LngLat } from './geo';
import type { Bed, MovementHour } from './movement';
import { sunTimes } from './sun';

/**
 * The three answers a hunter wants at the truck: where deer bedded after last night's feeding, the
 * way they walk back to those beds this morning, and (from `topSitSpots`) where to sit. This is the
 * first two, read from the model's pre-dawn hour. A prediction from food, terrain, wind and thermals.
 */
export interface Route {
  /** Where the deer leave the food. */
  from: LngLat;
  /** The bed they're heading for. */
  to: LngLat;
  /** Food to bed, in walking order. */
  coordinates: LngLat[];
  weight: number;
}

export interface HuntOutlook {
  beds: Bed[];
  routes: Route[];
  summary: string;
}

/** A dark hour shortly before first light, when last night's feeding is done and the walk back starts. */
export function predawn(date: Date, lat: number, lng: number): Date {
  const rise = sunTimes(date, lat, lng).sunrise;
  return new Date((rise ?? date).getTime() - 45 * 60e3);
}

export function huntOutlook(h: MovementHour, within?: Bounds): HuntOutlook {
  const on = (p: LngLat) => !within || insideBounds(within, p);
  const beds = h.beds.filter((b) => on(b.lngLat)).slice(0, 3);
  const routes: Route[] = h.trails
    .map((t) => ({ coordinates: t.coordinates.filter(on), weight: t.weight }))
    .filter((t) => t.coordinates.length >= 2)
    .slice(0, 4)
    .map((t) => ({ from: t.coordinates[0]!, to: t.coordinates[t.coordinates.length - 1]!, coordinates: t.coordinates, weight: t.weight }));
  const summary = !beds.length && !routes.length
    ? 'Nothing stands out on this map: no strong beds or routes.'
    : `${beds.length ? `Likely beds from last night: ${beds.length}. ` : 'No strong beds on this map. '}` +
      `${routes.length ? `${routes.length} likely route${routes.length > 1 ? 's' : ''} from food back to bed this morning.` : 'No clear route to bed.'}` +
      (h.line.includes('Bucks') ? ` ${h.line.split('. ').slice(-1)[0]}` : '');
  const withMarks = h.signLines?.length ? `${summary} ${h.signLines.join(' ')}` : summary;
  return { beds, routes, summary: withMarks };
}
