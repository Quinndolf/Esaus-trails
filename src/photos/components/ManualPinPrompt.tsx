import { useState } from 'react';
import { fileStateLine } from '../details';
import { usePhotoPins } from '../store';
import { usePhotoUrl } from '../usePhotoUrl';
import { getDeviceFix } from './usePhotoPicker';

/**
 * Shown when a photo has no GPS in it. The hunter taps the map where it was
 * taken (handled by useManualPinDrop), or uses where they're standing.
 */
export function ManualPinPrompt() {
  const pending = usePhotoPins((s) => s.pending);
  const placePending = usePhotoPins((s) => s.placePending);
  const cancelPending = usePhotoPins((s) => s.cancelPending);
  const thumb = usePhotoUrl(pending?.photoId, 'thumb');
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!pending) return null;

  async function useMyLocation() {
    setLocating(true);
    setError(null);
    const fix = await getDeviceFix();
    setLocating(false);
    if (!fix) {
      setError("Couldn't get your location. Tap the map instead.");
      return;
    }
    await placePending(fix.position, 'manual');
  }

  return (
    <div className="manual-pin" role="dialog" aria-label="Place photo on map">
      {thumb && <img className="manual-pin__thumb" src={thumb} alt="" />}
      <div className="manual-pin__body">
        <strong>No location in this photo</strong>
        <span>
          {pending.meta.locationStripped
            ? 'Your phone removed the location when you picked it. Try "Browse files" to keep it, or tap the map where you took it.'
            : pending.meta.read && !pending.meta.read.failed
              ? "No location reached the app. Either the camera didn't save one, or the phone removed it on the way in. Check that the camera's location tag is on, or tap the map where you took it."
              : 'Tap the map where you took it.'}
        </span>
        {pending.routeSuggestion && (
          <span>
            Your hunt route has you about here when it was taken
            {pending.meta.takenAt ? ` (${new Date(pending.meta.takenAt).toLocaleTimeString(undefined, { timeStyle: 'short' })})` : ''}.
            Use that spot, or tap the map to put it somewhere else.
          </span>
        )}
        {fileStateLine(pending.meta) && <span className="manual-pin__diag">{fileStateLine(pending.meta)}</span>}
        {error && <span className="manual-pin__error">{error}</span>}
      </div>
      <div className="manual-pin__actions">
        {pending.routeSuggestion && (
          <button type="button" onClick={() => void placePending({ lng: pending.routeSuggestion!.lng, lat: pending.routeSuggestion!.lat }, 'hunt-route')}>
            Use hunt route spot
          </button>
        )}
        <button type="button" onClick={() => void useMyLocation()} disabled={locating}>
          {locating ? 'Locating…' : 'Use my location'}
        </button>
        <button type="button" className="is-quiet" onClick={() => void cancelPending()}>
          Cancel
        </button>
      </div>
    </div>
  );
}
