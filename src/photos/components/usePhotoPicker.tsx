import { useRef, useState, type ReactNode } from 'react';
import { usePhotoPins } from '../store';
import { expandZips } from '../unzip';
import type { LngLat } from '../types';

interface DeviceFix {
  position: LngLat;
  altitude: number | null;
}

/** Current GPS fix, or null if the hunter said no or there's no signal. */
export function getDeviceFix(timeoutMs = 8000): Promise<DeviceFix | null> {
  if (!('geolocation' in navigator)) return Promise.resolve(null);
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (p) =>
        resolve({
          position: { lat: p.coords.latitude, lng: p.coords.longitude },
          altitude: p.coords.altitude,
        }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 30_000 },
    );
  });
}

/**
 * Chrome on Android opens the system photo picker when every accepted type is an image, and Android removes the
 * location from pictures that picker hands over. Listing one non-image type makes it open the file browser
 * instead, which hands over the original file. Not every phone behaves the same, so this sits beside the normal
 * camera roll button rather than replacing it.
 */
export const FILE_BROWSER_ACCEPT = 'image/*,application/octet-stream';
export const isAndroid = () => typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent);

export interface PhotoPicker {
  takePhoto(): void;
  chooseFromRoll(): void;
  /** Opens the phone's file browser instead of its photo picker; on Android that can keep the photo's location. */
  browseFiles(): void;
  /** Pick a zip of pictures made by the phone's file app. The pictures inside keep their location. */
  chooseZip(): void;
  busy: boolean;
  /** Hidden file inputs; render these somewhere that stays mounted while a photo is being added. */
  inputs: ReactNode;
}

/**
 * Two ways in: shoot a photo now, or pick from the camera roll.
 * The camera input uses `capture` so phones open straight to the camera.
 * `onPicked` runs once files are chosen, e.g. to close a sheet so the
 * hunter can see the map if a photo needs placing by hand.
 */
export function usePhotoPicker(onPicked?: () => void): PhotoPicker {
  const addPhoto = usePhotoPins((s) => s.addPhoto);
  const cameraInput = useRef<HTMLInputElement>(null);
  const rollInput = useRef<HTMLInputElement>(null);
  const browseInput = useRef<HTMLInputElement>(null);
  const zipInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function handleFiles(input: HTMLInputElement, capturedNow: boolean) {
    // Copy before clearing: the FileList is live and empties with the input.
    // Copy the bytes into memory right away: on some phones the picked file points at a temporary copy that can
    // stop being readable once the input is cleared or the page changes, and that looks like "no location".
    const files = await expandZips(await Promise.all(Array.from(input.files ?? []).map(snapshotFile)));
    input.value = '';
    if (!files.length) return;
    onPicked?.();
    setBusy(true);
    try {
      // Get the fix while the photo is fresh; it's only used if EXIF has no GPS.
      const fix = capturedNow ? await getDeviceFix() : null;
      // Several from the roll are added one at a time; any without GPS
      // waits its turn for a manual drop.
      for (const file of files) {
        const result = await addPhoto(file, {
          capturedNow,
          devicePosition: fix?.position,
          deviceAltitude: fix?.altitude,
        });
        if (result.kind === 'needs-location') await waitForPendingToClear();
      }
    } finally {
      setBusy(false);
    }
  }

  return {
    takePhoto: () => cameraInput.current?.click(),
    chooseFromRoll: () => rollInput.current?.click(),
    browseFiles: () => browseInput.current?.click(),
    chooseZip: () => zipInput.current?.click(),
    busy,
    inputs: (
      <>
        <input
          ref={cameraInput}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          onChange={(e) => void handleFiles(e.currentTarget, true)}
        />
        <input
          ref={rollInput}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => void handleFiles(e.currentTarget, false)}
        />
        <input ref={browseInput} type="file" accept={FILE_BROWSER_ACCEPT} multiple hidden onChange={(e) => void handleFiles(e.currentTarget, false)} />
        <input ref={zipInput} type="file" accept=".zip,application/zip" hidden onChange={(e) => void handleFiles(e.currentTarget, false)} />
      </>
    ),
  };
}

function waitForPendingToClear(): Promise<void> {
  return new Promise((resolve) => {
    const unsub = usePhotoPins.subscribe((s) => {
      if (!s.pending) {
        unsub();
        resolve();
      }
    });
  });
}

async function snapshotFile(file: File): Promise<File> {
  try {
    const bytes = await file.arrayBuffer();
    return new File([bytes], file.name, { type: file.type || 'image/jpeg', lastModified: file.lastModified });
  } catch {
    return file;
  }
}
