import { useEffect, useState } from 'react';
import type { LngLat } from '../map/geo';
import { describePhotoDetails, photoWeather, weatherLine, type PhotoDetails } from './details';
import { readPhotoMeta } from './exif';
import { getPhoto } from './photoDb';

/**
 * What a saved picture says about itself: time taken, direction faced, its own GPS spot, and the wind and
 * temperature then. Read from the stored photo each time, so older markers get it too. Changes nothing.
 */
export function PhotoDetailsCard({ photoId, marker, index }: { photoId: string; marker: LngLat; index: number }) {
  const [details, setDetails] = useState<PhotoDetails | null>(null);
  const [weather, setWeather] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setDetails(null);
    setWeather(null);
    void (async () => {
      const photo = await getPhoto(photoId);
      if (!photo || cancelled) return;
      const meta = await readPhotoMeta(photo.blob);
      if (cancelled) return;
      setDetails(describePhotoDetails(meta, marker));
      if (meta.takenAt) {
        const at: LngLat = meta.position ? [meta.position.lng, meta.position.lat] : marker;
        const w = await photoWeather(at, meta.takenAt);
        if (!cancelled && w) setWeather(weatherLine(w));
      }
    })();
    return () => {
      cancelled = true;
    };
    // marker is a fresh tuple identity at times; its values are what matter.
  }, [photoId, marker[0], marker[1]]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!details) return null;
  return (
    <dl className="wp-meta wp-photo-details" aria-label={`Photo ${index + 1} details`}>
      <dt>Photo {index + 1}</dt>
      <dd>{details.empty ?? 'Read from the picture'}</dd>
      {details.lines.map((l) => (
        <div key={l.label} className="wp-detail-row">
          <dt>{l.label}</dt>
          <dd>{l.value}</dd>
        </div>
      ))}
      {details.note && <dd className="hint" style={{ gridColumn: '1 / -1' }}>{details.note}</dd>}
      {weather && (
        <div className="wp-detail-row">
          <dt>Weather then</dt>
          <dd>{weather}</dd>
        </div>
      )}
    </dl>
  );
}
