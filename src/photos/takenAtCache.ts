import { readPhotoMeta } from './exif';
import { getPhoto } from './photoDb';

/** When each saved picture was taken (null = it says nothing). Filled in the background; lives only in memory. */
const taken = new Map<string, string | null>();

export const cachedTakenAt = (photoId: string): string | null | undefined => taken.get(photoId);

/** Reads the time for any pictures not seen yet. Resolves true when something new was learned. */
export async function warmTakenAt(photoIds: string[]): Promise<boolean> {
  let learned = false;
  for (const id of photoIds) {
    if (taken.has(id)) continue;
    try {
      const photo = await getPhoto(id);
      if (!photo) continue;
      const t = (await readPhotoMeta(photo.blob)).takenAt;
      taken.set(id, t);
      if (t) learned = true;
    } catch {
      /* leave it unread; the marker's own time is used */
    }
  }
  return learned;
}
