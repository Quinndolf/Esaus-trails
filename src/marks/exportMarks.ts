import { getPhoto } from '../photos/photoDb';
import { makeThumbnail } from '../photos/thumbnail';
import type { PhotoPin } from '../photos/types';
import type { Shape, Track, Waypoint } from '../tools/types';

/**
 * One plain JSON file holding everything the hunter chose to share: marks,
 * notes, tags, places, dates, and (optionally) small copies of the photos.
 * Nothing is sent anywhere; the hunter sends the file themselves.
 */
export const EXPORT_FORMAT = 'esaus-trails-marks';
export const EXPORT_VERSION = 1;
/** Photos are shrunk to this many pixels on the long side so the file stays small. */
export const EXPORT_PHOTO_PX = 1024;

export interface ExportSource {
  waypoints: Waypoint[];
  pins: PhotoPin[];
  tracks: Track[];
  shapes: Shape[];
}

export interface MarksExport {
  format: typeof EXPORT_FORMAT;
  version: number;
  exportedAt: string;
  counts: { waypoints: number; photos: number; tracks: number; shapes: number; images: number };
  /** All coordinates are [longitude, latitude] in degrees. */
  waypoints: Waypoint[];
  photoPins: (Omit<PhotoPin, 'position' | 'upload'> & { position: [number, number]; imageFile: string | null })[];
  tracks: { id: string; name: string; startedAt: string; endedAt: string; distanceM: number; points: [number, number, number, number | null][] }[];
  shapes: Shape[];
  /** photoId -> small JPEG as a data: URL. Empty when photos were left out. */
  images: Record<string, string>;
}

const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });

/** A small JPEG data URL for one stored photo, or null if it can't be read or shrunk. */
async function photoDataUrl(photoId: string): Promise<string | null> {
  const p = await getPhoto(photoId);
  if (!p) return null;
  const small = await makeThumbnail(p.blob, EXPORT_PHOTO_PX);
  // If the browser can't decode it (e.g. HEIC), fall back to the stored thumbnail, never the huge original.
  const blob = small ?? p.thumb;
  return blob ? toDataUrl(blob) : null;
}

export async function buildExport(src: ExportSource, opts: { photos: boolean }, now = new Date()): Promise<MarksExport> {
  const ids = new Set<string>();
  for (const p of src.pins) ids.add(p.photoId);
  for (const w of src.waypoints) w.photoIds?.forEach((id) => ids.add(id));

  const images: Record<string, string> = {};
  if (opts.photos) {
    for (const id of ids) {
      try {
        const url = await photoDataUrl(id);
        if (url) images[id] = url;
      } catch {
        /* one unreadable photo should not block the share */
      }
    }
  }

  return {
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    exportedAt: now.toISOString(),
    counts: { waypoints: src.waypoints.length, photos: src.pins.length, tracks: src.tracks.length, shapes: src.shapes.length, images: Object.keys(images).length },
    waypoints: src.waypoints,
    photoPins: src.pins.map(({ upload: _u, position, ...p }) => ({ ...p, position: [position.lng, position.lat] as [number, number], imageFile: images[p.photoId] ? p.photoId : null })),
    tracks: src.tracks.map((t) => ({
      id: t.id,
      name: t.name,
      startedAt: new Date(t.startedAt).toISOString(),
      endedAt: new Date(t.endedAt).toISOString(),
      distanceM: Math.round(t.distance),
      points: t.points.map((q) => [q.lngLat[0], q.lngLat[1], q.time, q.altitude]),
    })),
    shapes: src.shapes,
    images,
  };
}

export const exportFileName = (now = new Date()) => `esau-marks-${now.toISOString().slice(0, 10)}.json`;

export function exportToFile(data: MarksExport, now = new Date()): File {
  return new File([JSON.stringify(data)], exportFileName(now), { type: 'application/json' });
}

export type ShareResult = 'shared' | 'saved' | 'cancelled';

/**
 * Opens the phone's share sheet with an already-built file; where that isn't
 * available, downloads it. Call this straight from a tap: phones refuse the
 * share sheet if slow work (building the file) came between the tap and here.
 */
export async function shareFile(file: File): Promise<ShareResult> {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: "Esau's Trails marks" });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled';
      /* share failed for another reason: fall through to a download */
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'saved';
}
