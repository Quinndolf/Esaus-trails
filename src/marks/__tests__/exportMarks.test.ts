// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { buildExport, exportFileName } from '../exportMarks';

// jsdom's fake IndexedDB drops Blobs, so stand in for the photo store.
vi.mock('../../photos/photoDb', () => ({
  getPhoto: async (id: string) =>
    id === 'ph1' ? { id, blob: new Blob(['x'], { type: 'image/jpeg' }), thumb: new Blob(['t'], { type: 'image/jpeg' }) } : undefined,
}));

const pin = { id: 'p1', photoId: 'ph1', name: 'Rub line', notes: 'fresh', tags: ['rub'], position: { lng: -85.5, lat: 37.1 }, altitude: 200, takenAt: '2026-11-02T12:00:00Z', heading: null, source: 'exif', createdAt: '2026-11-02T12:00:00Z', updatedAt: '2026-11-02T12:00:00Z', upload: 'local-only' } as any;
const wp = { id: 'w1', name: 'Stand', icon: 'stand', notes: 'n', position: [-85.5, 37.2], altitude: null, photoIds: [], createdAt: '2026-11-01T00:00:00Z', updatedAt: '2026-11-01T00:00:00Z' } as any;
const track = { id: 't1', name: 'Walk', startedAt: 1000, endedAt: 2000, distance: 123.6, points: [{ lngLat: [-85.5, 37.3], time: 1000, altitude: 5 }] } as any;

describe('buildExport', () => {
  it('keeps names, notes, tags, places and dates', async () => {
    const out = await buildExport({ waypoints: [wp], pins: [pin], tracks: [track], shapes: [] }, { photos: false });
    expect(out.format).toBe('esaus-trails-marks');
    expect(out.counts).toMatchObject({ waypoints: 1, photos: 1, tracks: 1, images: 0 });
    expect(out.photoPins[0]).toMatchObject({ name: 'Rub line', notes: 'fresh', tags: ['rub'], position: [-85.5, 37.1], imageFile: null });
    expect(out.tracks[0].points[0]).toEqual([-85.5, 37.3, 1000, 5]);
    expect(out.tracks[0].distanceM).toBe(124);
    expect(out.images).toEqual({});
  });

  it('includes a small copy of each photo when asked (falls back to the thumbnail when it cannot shrink)', async () => {
    const out = await buildExport({ waypoints: [], pins: [pin], tracks: [], shapes: [] }, { photos: true });
    expect(out.images.ph1).toMatch(/^data:image\/jpeg;base64,/);
    expect(out.photoPins[0].imageFile).toBe('ph1');
    expect(out.counts.images).toBe(1);
  });

  it('names the file by date', () => {
    expect(exportFileName(new Date('2027-01-01T10:00:00Z'))).toBe('esau-marks-2027-01-01.json');
  });
});
