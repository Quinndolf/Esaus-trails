import { distance } from '../map/geo';
import type { TrackPoint } from './types';

/** A whitetail sit past this long in one spot, with nothing seen, is worth rethinking. */
export const LONG_SIT_MS = 3 * 3600e3;
const SAT_WITHIN_M = 50;
const WIND_SWING_DEG = 60;
/** Don't second-guess a spot the moment the hunter settles into it. */
const SETTLE_MS = 20 * 60e3;
/** Thermals turn over around sunrise (warm air starts climbing) and sunset (cool air starts sinking). */
const FLIP_BEFORE_SUNSET_MS = 45 * 60e3;
const FLIP_AFTER_SUNRISE_MS = 90 * 60e3;

export interface MoveNudge {
  id: 'wind_swung' | 'long_sit' | 'thermal_flip' | 'move_spot';
  title: string;
  detail: string;
}

const COMPASS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
const compass = (deg: number) => COMPASS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];

/**
 * When the hunter settled where they are now: the time of the first point after the last one more than 50 m away.
 * A recording gap is not sitting still, so it also ends the sit. Null with nothing recorded.
 */
export function sitStartedAt(points: TrackPoint[]): number | null {
  if (!points.length) return null;
  const here = points[points.length - 1].lngLat;
  for (let i = points.length - 1; i >= 0; i--) {
    if (distance(points[i].lngLat, here) > SAT_WITHIN_M) return points[i + 1].time;
    if (points[i].gap) return points[i].time;
  }
  return points[0].time;
}

export interface NudgeInput {
  now: number;
  sitStart: number | null;
  /** Degrees the wind blows from, when the hunter sat down and now. Null when Esau has no reading. */
  windThen: number | null;
  windNow: number | null;
  sunrise: number | null;
  sunset: number | null;
  /** Esau's read of where the hunter is sitting, only when it says move. Null when it says stay or has no read. */
  spotCall?: { pct: number; detail: string } | null;
}

/** Plain reasons to move or re-check, from what is known. Nothing here is guessed: no reading, no nudge. */
export function moveNudges(i: NudgeInput): MoveNudge[] {
  const out: MoveNudge[] = [];
  if (i.windThen != null && i.windNow != null) {
    const d = Math.abs(((i.windNow - i.windThen + 540) % 360) - 180);
    if (d >= WIND_SWING_DEG) {
      out.push({
        id: 'wind_swung',
        title: 'The wind has swung',
        detail: `It blew from the ${compass(i.windThen)} when you sat down and now comes from the ${compass(i.windNow)}. Your scent is going somewhere new. Check it against the trails before you stay.`,
      });
    }
  }
  if (i.spotCall && i.sitStart != null && i.now - i.sitStart >= SETTLE_MS) {
    out.push({ id: 'move_spot', title: 'Esau says move', detail: i.spotCall.detail });
  }
  if (i.sitStart != null && i.now - i.sitStart >= LONG_SIT_MS) {
    out.push({
      id: 'long_sit',
      title: 'Long sit',
      detail: 'You have been in this spot about three hours. If nothing has moved, ease over to your next spot quietly, or stay only if this one has a reason.',
    });
  }
  const nearSunset = i.sunset != null && i.now <= i.sunset && i.sunset - i.now <= FLIP_BEFORE_SUNSET_MS;
  const nearSunrise = i.sunrise != null && i.now >= i.sunrise && i.now - i.sunrise <= FLIP_AFTER_SUNRISE_MS;
  if (nearSunset || nearSunrise) {
    out.push({
      id: 'thermal_flip',
      title: 'Thermals are turning',
      detail: nearSunset
        ? 'Near sunset the air starts sinking downhill and carrying your scent with it. Sit so that downhill is away from the trails.'
        : 'After sunrise the air starts climbing uphill and carrying your scent with it. Sit so that uphill is away from the trails.',
    });
  }
  return out;
}
