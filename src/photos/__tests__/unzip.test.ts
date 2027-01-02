// @vitest-environment jsdom
import { zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { readPhotoMeta } from '../exif';
import { expandZips } from '../unzip';
import { jpegFile } from './fixtures';

function bytesOf(f: File): Promise<Uint8Array> {
  return new Promise((res) => { const r = new FileReader(); r.onload = () => res(new Uint8Array(r.result as ArrayBuffer)); r.readAsArrayBuffer(f); });
}

describe('pictures from a zip', () => {
  it('keeps the location inside the pictures', async () => {
    const pic = jpegFile({ lat: 37.5, lng: -84.5, takenAt: '2026:11:08 06:42:10' });
    const zip = new File([zipSync({ 'DCIM/Camera/a.jpg': await bytesOf(pic), 'notes.txt': new Uint8Array([1]) })], 'pics.zip', { type: 'application/zip' });
    const out = await expandZips([zip, jpegFile(null, 'plain.jpg')]);
    expect(out.map((f) => f.name).sort()).toEqual(['a.jpg', 'plain.jpg']);
    const meta = await readPhotoMeta(out.find((f) => f.name === 'a.jpg')!);
    expect(meta.position?.lat).toBeCloseTo(37.5, 3);
  });
  it('skips a broken zip without failing', async () => {
    const bad = new File([new Uint8Array([1, 2, 3])], 'bad.zip', { type: 'application/zip' });
    expect(await expandZips([bad])).toEqual([]);
  });
});
