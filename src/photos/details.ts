import { cardinal, distance, metersToFeet, type LngLat } from '../map/geo';
import { weatherAt } from '../model/weather';
import { parseOpenMeteo } from '../model/openMeteo';
import { pastWeatherUrl } from '../sightings/history';
import type { PhotoMeta } from './types';

export interface DetailLine {
  label: string;
  value: string;
}
export interface PhotoDetails {
  lines: DetailLine[];
  /** Set when the photo had nothing readable. */
  empty: string | null;
  /** Extra plain-language note shown under the lines (for example: location removed by the phone). */
  note?: string | null;
}

/** Closer than this, the photo spot and the marker are the same place as far as GPS is concerned. */
const SAME_SPOT_M = 30;
/** Open-Meteo's past_days reaches back this far. */
export const WEATHER_HISTORY_DAYS = 92;

/** One plain line on what the file really held, so a phone can tell us why a location is missing. */
export function fileStateLine(meta: PhotoMeta): string | null {
  const r = meta.read;
  if (!r) return null;
  const size = r.bytes >= 1e6 ? `${(r.bytes / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(r.bytes / 1e3))} KB`;
  const kind = r.type.replace('image/', '').toUpperCase();
  const what = r.failed
    ? "the app couldn't read the file"
    : meta.position
      ? 'a location was read'
      : meta.locationStripped
        ? 'a blank location (the phone removed it)'
        : r.hadExif
          ? 'camera details but no location'
          : 'no camera details at all';
  return `The file held: ${what} (${kind}, ${size}).`;
}

export function offsetFromMarker(photo: { lng: number; lat: number }, marker: LngLat): { meters: number } | null {
  const meters = distance([photo.lng, photo.lat], marker);
  return meters > SAME_SPOT_M ? { meters } : null;
}

/** What the photo itself says. Local only: nothing here leaves the phone. */
export function describePhotoDetails(meta: PhotoMeta, marker: LngLat): PhotoDetails {
  const lines: DetailLine[] = [];
  if (meta.takenAt) {
    lines.push({ label: 'Taken', value: new Date(meta.takenAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) });
  }
  if (meta.heading != null) {
    lines.push({ label: 'Facing', value: `${cardinal(meta.heading)} (${Math.round(meta.heading)}°)` });
  }
  if (meta.position) {
    const off = offsetFromMarker(meta.position, marker);
    lines.push({
      label: 'Photo GPS',
      value: `${meta.position.lat.toFixed(5)}, ${meta.position.lng.toFixed(5)}` + (off ? ` (${Math.round(metersToFeet(off.meters)).toLocaleString()} ft from the marker)` : ''),
    });
  }
  if (meta.altitude != null) {
    lines.push({ label: 'Photo elevation', value: `${Math.round(metersToFeet(meta.altitude)).toLocaleString()} ft` });
  }
  const note = meta.locationStripped ? ' The phone removed this picture\'s location when it was picked. On Android, try "Browse files" to keep it.' : '';
  return {
    lines,
    empty: lines.length ? null : 'No details saved in this photo. Some phones strip the time and location from pictures.' + note,
    note: lines.length ? note.trim() || null : fileStateLine(meta),
  };
}

export interface PhotoWeather {
  tempF: number;
  windFrom: number;
  windMph: number;
}

type Fetcher = (url: string) => Promise<{ ok: boolean; json(): Promise<unknown> }>;

/**
 * Wind and temperature around the time the picture was taken, from the free Open-Meteo history the app already
 * uses. Only time and place go out. Null when the photo is older than the history, or the lookup fails.
 */
export async function photoWeather(at: LngLat, takenAtIso: string, fetcher: Fetcher = (u) => fetch(u)): Promise<PhotoWeather | null> {
  const t = Date.parse(takenAtIso);
  if (!Number.isFinite(t)) return null;
  const ageDays = (Date.now() - t) / 86400e3;
  if (ageDays < -0.1 || ageDays > WEATHER_HISTORY_DAYS - 1) return null;
  try {
    const res = await fetcher(pastWeatherUrl(at[1], at[0], Math.ceil(ageDays) + 1));
    if (!res.ok) return null;
    const fc = parseOpenMeteo(await res.json(), at[1], at[0], new Date());
    if (!fc.hours.length) return null;
    const w = weatherAt(fc, new Date(t));
    if (w.extrapolated) return null;
    return { tempF: Math.round(w.tempF), windFrom: w.windFrom, windMph: Math.round(w.windMph) };
  } catch {
    return null;
  }
}

export function weatherLine(w: PhotoWeather): string {
  return `Wind from the ${cardinal(w.windFrom)} at ${w.windMph} mph, ${w.tempF}°F`;
}
