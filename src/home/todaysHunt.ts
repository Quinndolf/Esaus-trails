import type { Bounds, LngLat } from '../model/geo';
import type { ConditionsModel } from '../model/conditions';
import { huntOutlook, predawn, type HuntOutlook } from '../model/huntOutlook';
import type { MovementModel } from '../model/movement';

/** The next dark hour before first light that is still ahead: this morning if it hasn't come yet, else tomorrow's. */
export function nextPredawn(now: Date, lat: number, lng: number): Date {
  let t = predawn(now, lat, lng);
  for (let i = 1; i <= 2 && t.getTime() <= now.getTime(); i++) t = predawn(new Date(now.getTime() + i * 24 * 3600e3), lat, lng);
  return t;
}

export interface TodaysHunt {
  at: Date;
  whenLabel: string;
  outlook: HuntOutlook;
}

/** Last night's beds and the walks back to them at pre-dawn, read from the model. Nothing here is invented. */
export function todaysHunt(o: {
  conditions: ConditionsModel;
  movement: MovementModel;
  now: Date;
  center: LngLat;
  view?: Bounds | null;
}): TodaysHunt {
  const [lng, lat] = o.center;
  const at = nextPredawn(o.now, lat, lng);
  const hc = o.conditions.at(at);
  const h = o.movement.at(hc.sun, hc.weather, hc.wind, hc.atmosphere.movementFactor, at);
  const sameDay = at.toDateString() === o.now.toDateString();
  return { at, whenLabel: `${sameDay ? 'This' : 'Tomorrow'} morning`, outlook: huntOutlook(h, o.view ?? undefined) };
}
