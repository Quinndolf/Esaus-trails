import { pressureWord, type PressureWord } from '../model/atmosphere';
import { weatherAt } from '../model/weather';
import type { Forecast } from '../model/types';
import { MIN_FOR_INSIGHT, type Sighting } from './model';

/**
 * Weather history for your sightings, from Open-Meteo's forecast endpoint with `past_days` (free, no key, and
 * a host the app already uses). Weather is looked up by time and place; the sighting itself stays on the phone.
 */
export function pastWeatherUrl(lat: number, lon: number, days = 30): string {
  const q = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lon.toFixed(4),
    hourly: 'temperature_2m,wind_speed_10m,wind_direction_10m,surface_pressure',
    wind_speed_unit: 'mph',
    temperature_unit: 'fahrenheit',
    timeformat: 'unixtime',
    past_days: String(Math.min(92, Math.max(1, Math.round(days)))),
    forecast_days: '1',
  });
  return `https://api.open-meteo.com/v1/forecast?${q}`;
}

export interface PastConditions {
  tempF: number;
  windFromDeg: number;
  windMph: number;
  /** hPa change over the 3 hours before. */
  pressureChange3h: number | null;
  pressureWord: PressureWord | null;
}

export function conditionsFor(forecast: Forecast, at: Date): PastConditions {
  const now = weatherAt(forecast, at);
  const before = weatherAt(forecast, new Date(at.getTime() - 3 * 3600e3));
  const change = now.pressureHpa != null && before.pressureHpa != null ? now.pressureHpa - before.pressureHpa : null;
  return { tempF: now.tempF, windFromDeg: now.windFrom, windMph: now.windMph, pressureChange3h: change, pressureWord: change == null ? null : pressureWord(change) };
}

/** "3 of 5 sightings came while pressure was falling." Only for sightings inside the forecast's span. */
export function weatherLines(list: Sighting[], forecast: Forecast): string[] {
  if (!forecast.hours.length) return [];
  const t0 = Date.parse(forecast.hours[0]!.at);
  const t1 = Date.parse(forecast.hours[forecast.hours.length - 1]!.at);
  const inside = list.filter((s) => s.kind !== 'sign' && s.at >= t0 && s.at <= t1);
  if (inside.length < MIN_FOR_INSIGHT) return [];
  const tally = new Map<string, number>();
  for (const s of inside) {
    const w = conditionsFor(forecast, new Date(s.at)).pressureWord;
    if (w) tally.set(w, (tally.get(w) ?? 0) + 1);
  }
  const top = [...tally.entries()].sort((a, b) => b[1] - a[1])[0];
  if (!top) return [];
  return [`${top[1]} of ${inside.length} sightings came while pressure was ${top[0]}.`];
}
