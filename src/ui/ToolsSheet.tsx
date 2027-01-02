import { usePhotoPins } from '../photos/store';
import { useTools } from '../tools/store';
import { CallButton } from '../calls/CallButton';
import { BottomSheet } from './BottomSheet';

interface Props {
  open: boolean;
  onClose: () => void;
  onPhotos: () => void;
  onMarkLocation: () => void;
  onSaved: () => void;
  onCalls: () => void;
  /** Animal-specific tiles show only when the hunted animal has them (calls). */
  hasCalls: boolean;
  callsHint: string;
  /** Opens the "Did you snag anything?" question. */
  onDone: () => void;
  onJournal: () => void;
  onGotOne: () => void;
  hasProperty: boolean;
  onGoProperty: () => void;
  onSetProperty: () => void;
  onClearProperty: () => void;
  /** Set when a drawn area exists; makes the newest one the farm boundary. */
  hasArea: boolean;
  hasBoundary: boolean;
  onSetBoundary: () => void;
  onClearBoundary: () => void;
}

/** The Swiss-army knife: every map tool in one sheet. */
export function ToolsSheet({ open, onClose, onPhotos, onMarkLocation, onSaved, onCalls, hasCalls, callsHint, onDone, onJournal, onGotOne, hasProperty, onGoProperty, onSetProperty, onClearProperty, hasArea, hasBoundary, onSetBoundary, onClearBoundary }: Props) {
  const setMode = useTools((s) => s.setMode);
  const recording = useTools((s) => s.recording);
  const startTrack = useTools((s) => s.startTrack);
  const stopTrack = useTools((s) => s.stopTrack);
  const counts = useTools((s) => s.waypoints.length + s.shapes.length + s.tracks.length) + usePhotoPins((s) => s.pins.length);

  const pick = (fn: () => void) => () => {
    fn();
    onClose();
  };

  const property = hasProperty
    ? [
        { id: 'prop-go', name: 'Go to my property', hint: 'Fly back to your land', run: pick(onGoProperty) },
        { id: 'prop-set', name: 'Move my property here', hint: 'Use what is on screen', run: pick(onSetProperty) },
        { id: 'prop-clear', name: 'Forget my property', hint: 'Open on your location again', run: pick(onClearProperty) },
      ]
    : [{ id: 'prop-set', name: 'Set my property', hint: 'Center the map on your land first', run: pick(onSetProperty) }];

  const boundary = hasBoundary
    ? [{ id: 'bound-clear', name: 'Forget my boundary', hint: 'Sit spots can go anywhere again', run: pick(onClearBoundary) }]
    : hasArea
      ? [{ id: 'bound-set', name: 'Use my last area as my boundary', hint: 'Sit spots stay on your land', run: pick(onSetBoundary) }]
      : [{ id: 'bound-how', name: 'Mark my boundary', hint: 'Draw area around your land, save it, then tap here', run: pick(() => setMode('draw-area')) }];

  const tools = [
    { id: 'mark', name: 'Mark my location', hint: 'Red X where you stand', run: pick(onMarkLocation), primary: true },
    { id: 'drop', name: 'Drop waypoint', hint: 'Tap the map to place it', run: pick(() => setMode('drop-waypoint')) },
    ...property,
    ...boundary,
    { id: 'saved', name: 'My Marks', hint: counts ? `${counts} saved` : 'Waypoints, photos, tracks', run: onSaved },
    { id: 'photos', name: 'Photos', hint: 'Take or add a photo', run: onPhotos },
    ...(hasCalls ? [{ id: 'calls', name: 'Calls', hint: callsHint, run: onCalls }] : []),
    { id: 'measure', name: 'Measure distance', hint: 'Tap points on the map', run: pick(() => setMode('measure')) },
    { id: 'line', name: 'Draw line', hint: 'Routes, fence lines', run: pick(() => setMode('draw-line')) },
    { id: 'area', name: 'Draw area', hint: 'Plots, fields, acreage', run: pick(() => setMode('draw-area')) },
    recording
      ? { id: 'track', name: 'End hunt', hint: 'Stop tracking and save the route', run: pick(() => void stopTrack()), live: true }
      : { id: 'track', name: 'Begin hunt', hint: 'Track your route, time and elevation', run: pick(startTrack) },
    { id: 'gotone', name: 'Got one', hint: 'Tagging and check-in steps', run: onGotOne },
    { id: 'journal', name: 'Hunt journal', hint: 'Past hunts and debriefs', run: onJournal },
    { id: 'done', name: 'Done hunting', hint: 'Did you snag anything?', run: pick(onDone) },
  ];

  return (
    <BottomSheet title="Tools" open={open} onClose={onClose}>
      {hasCalls && (
        <div className="tool-call">
          <CallButton />
        </div>
      )}
      <div className="tool-grid">
        {tools.map((t) => (
          <button
            key={t.id}
            className={`tool-tile ${'primary' in t && t.primary ? 'is-primary' : ''} ${'live' in t && t.live ? 'is-live' : ''}`}
            onClick={t.run}
          >
            {t.name}
            <span className="hint">{t.hint}</span>
          </button>
        ))}
      </div>
    </BottomSheet>
  );
}
