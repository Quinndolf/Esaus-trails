import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Map as MLMap } from 'maplibre-gl';
import type { BasemapId } from './map/basemaps';
import { PEEK_COVER, aboveSheetOffset, cardinal, recenterOn, type LngLat } from './map/geo';
import { ALL_LAYERS, foldersFor, scopeLayerState } from './layers/registry';
import { offlineOverlays } from './layers/offline';
import { useLayerState } from './layers/useLayerState';
import { useMapLayers } from './layers/useMapLayers';
import { MapView, type LocationMode } from './map/MapView';
import { ThreeDButton } from './map/ThreeDButton';
import { bestFix, currentFix, gpsWanted, lastKnownFix, useGeolocation, type Fix } from './map/useGeolocation';
import { useLongPress } from './map/useLongPress';
import { usePageVisible } from './map/usePageVisible';
import { useHeading } from './map/useHeading';
import { EsauPanel, registerAnalyzer, useEsau, useEsauMap } from './esau/ui';
import { callsFor, CALL_GROUP_TITLE } from './calls/catalog';
import {
  isAwaitingPinDrop,
  ManualPinPrompt,
  PhotoPinSheet,
  PhotosSheet,
  flyToPin,
  useManualPinDrop,
  usePhotoPinMarkers,
  usePhotoPins,
} from './photos';
import { MoveNudges, ToolBar, TrackerChip, WaypointSheet, isToolCapturingTaps, useToolLayers, useTools } from './tools';
import { NorthButton } from './map/NorthButton';
import { CompassIcon, LayersIcon, LocateFilledIcon, LocateIcon, ToolsIcon } from './ui/icons';
import { CallsSheet } from './calls/CallsSheet';
import { GinsengGearSheet, GinsengHowToSheet, GinsengPill, GinsengRulesSheet, useGinsengLayer } from './ginseng/GinsengMode';
import { useGinseng } from './ginseng/store';
import { hourScope } from './hour/scope';
import { viewGround } from './hour/view';
import { useHour } from './hour/store';
import { LayersSheet } from './ui/LayersSheet';
import { OfflineSheet } from './ui/OfflineSheet';
import { ToolsSheet } from './ui/ToolsSheet';
import { AnalyzePill } from './home/AnalyzePill';
import { RouteToggle, useRouteLine } from './home/RouteToggle';
import { AdvisoryBanner, RangePill, useSitSpotMarkers } from './home/MapExtras';
import { TodaysHuntCard } from './home/TodaysHuntCard';
import { SpotWhyCard } from './home/SpotWhyCard';
import { MapKeyButton, MapKeyCard, WhatsThisCard, useExplain } from './home/MapKey';
import { pickExplainable } from './hour/legend';
import { AnimalChip } from './home/AnimalChip';
import { ExitPrompt } from './home/ExitPrompt';
import { HarvestSheet } from './home/HarvestSheet';
import { JournalSheet } from './journal/JournalSheet';
import { useReplayMarker } from './journal/useReplayMarker';
import { useWindLog } from './journal/useWindLog';
import { HourBar } from './home/HourBar';
import { MockChip } from './mock/MockChip';
import { justHeld, useMock } from './mock/store';
import { useMockHold } from './mock/useMockHold';
import { nextLocation } from './home/location';
import { Tutorial } from './home/Tutorial';
import { SearchBar } from './search/SearchBar';
import { MarksSheet, UndoToast } from './marks/MarksSheet';
import { useWeapon } from './home/weapon';
import { clearProperty, readProperty, saveProperty } from './property/store';
import './home/home.css';

// Opens on the hunter's last fix; first launch falls back to central Kentucky, where the prototype started.
const FALLBACK: LngLat = [-85.3, 37.6];
const BASEMAP_KEY = 'esau-basemap';

type Sheet = 'harvest' | 'layers' | 'offline' | 'tools' | 'photos' | 'saved' | 'calls' | null | 'journal';

function initialBasemap(): BasemapId {
  try {
    const v = localStorage.getItem(BASEMAP_KEY);
    if (v === 'satellite' || v === 'topo' || v === 'hybrid' || v === 'streets') return v;
  } catch {
    /* ignore */
  }
  return 'satellite';
}

export function App() {
  const [basemap, setBasemapState] = useState<BasemapId>(initialBasemap);
  const [mode, setMode] = useState<LocationMode>('follow');
  const [sheet, setSheet] = useState<Sheet>(null);
  const [map, setMap] = useState<MLMap | null>(null);
  const [start] = useState(() => lastKnownFix());
  const [property, setProperty] = useState(() => readProperty());
  const recording = useTools((s) => s.recording != null);
  const hasAreaShape = useTools((s) => s.shapes.some((x) => x.kind === 'area'));
  const visible = usePageVisible();
  useWindLog(recording);
  const replayAt = useReplayMarker(map);
  const showRoute = useCallback(
    (pts: [number, number][]) => {
      setSheet(null);
      if (!map || !pts.length) return;
      const lngs = pts.map((q) => q[0]);
      const lats = pts.map((q) => q[1]);
      map.fitBounds([[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]], { padding: 60, maxZoom: 17, duration: 600 });
    },
    [map],
  );
  const gpsOn = gpsWanted({ mode, recording, visible });
  const { fix: liveFix, status: gps } = useGeolocation(gpsOn);
  // Long-press 'find me' reading, and the last known spot, so the dot shows even before the live GPS locks on.
  const [found, setFound] = useState<Fix | null>(null);
  const realFix = liveFix ?? found;
  const fix = realFix ?? start; // the dot and camera may use the last-known spot; marks, tracks and Esau must not
  const compass = useHeading(mode === 'compass');
  const layers = useLayerState();
  // Layers meant for another animal are switched off on the map and left out of offline saves.
  const species = useEsau((s) => s.species);
  const scopedState = useMemo(() => scopeLayerState(layers.state, species), [layers.state, species]);
  const folders = useMemo(() => foldersFor(species), [species]);
  useMapLayers(map, ALL_LAYERS, scopedState);
  const offlineLayers = useMemo(() => offlineOverlays(scopedState), [scopedState]);

  const heading = compass.heading ?? fix?.heading ?? null;

  useEffect(() => registerAnalyzer(), []);
  useEffect(() => void usePhotoPins.getState().load(), []);
  usePhotoPinMarkers(map);
  useManualPinDrop(map);

  useEffect(() => void useTools.getState().load(), []);
  useToolLayers(map);
  useSitSpotMarkers(map);
  useRouteLine(map);
  useGinsengLayer(map);
  const ginsengOn = species === 'ginseng';
  // Picking Ginseng from Esau's animal chips counts as entering the mode too: rules first, then the ground.
  useEffect(() => {
    if (!ginsengOn || !map) return;
    const c = map.getCenter();
    useGinseng.getState().enter([c.lng, c.lat]);
  }, [ginsengOn, map]);
  // The hour slider is on the map from the start (like the Grok prototype): it opens itself once an animal is chosen.
  const hourWanted = hourScope(species) != null;
  const hourIdle = useHour((s) => s.status === 'idle');
  useEffect(() => {
    if (!map || !hourWanted || !hourIdle) return;
    void useHour.getState().load(viewGround(map));
  }, [map, hourWanted, hourIdle, start]);
  const mock = useMock((s) => s.pos);
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 3500);
    return () => clearTimeout(t);
  }, [notice]);

  // Feed GPS into the route tracker while it records.
  useEffect(() => {
    if (liveFix) useTools.getState().addFix({ lngLat: liveFix.lngLat, accuracy: liveFix.accuracy, altitude: liveFix.altitude, time: liveFix.time });
  }, [liveFix]);

  // Opening a waypoint brings it on screen above the sheet.
  const selectedWaypointId = useTools((s) => s.selectedWaypointId);
  useEffect(() => {
    const wp = useTools.getState().waypoints.find((w) => w.id === selectedWaypointId);
    if (!map || !wp) return;
    setMode((m) => (m === 'follow' ? 'free' : m));
    const h = map.getContainer().clientHeight;
    map.flyTo({ center: wp.position, zoom: Math.max(map.getZoom(), 16), offset: aboveSheetOffset(h, PEEK_COVER) });
    return () => {
      // Sheet closed (or another opened): don't leave the waypoint stranded at the top edge.
      if (useTools.getState().selectedWaypointId === null) recenterOn(map, wp.position);
    };
  }, [map, selectedWaypointId]);

  async function markMyLocation() {
    // Take the best reading we can get in a few seconds, never the last-known spot or a first coarse guess.
    setNotice('Finding your spot…');
    const here = await bestFix();
    if (!here) {
      setNotice('No GPS fix yet. Step into the open and try again.');
      return;
    }
    const t = new Date().toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    await useTools.getState().addWaypoint({ position: here.lngLat, altitude: here.altitude, accuracyM: Math.round(here.accuracy), icon: 'x', name: `Marked ${t}` });
    setFound(here);
    setNotice(here.accuracy > 50 ? `Marked, but GPS is only good to about ${Math.round(here.accuracy * 3.28)} ft. Step into the open and mark again for a tighter spot.` : null);
  }

  // Hold open map to pretend you're standing there: scent drift draws from that spot.
  useMockHold(map, () => !isAwaitingPinDrop() && !isToolCapturingTaps() && sheet === null);

  // Esau: a tap on open map reads that spot, unless a sheet, a photo pin drop or a map tool owns the tap.
  useEsauMap(
    map,
    () =>
      justHeld() ||
      isAwaitingPinDrop() ||
      isToolCapturingTaps() ||
      sheet !== null ||
      usePhotoPins.getState().selectedPinId !== null ||
      useTools.getState().selectedWaypointId !== null,
    (e) => {
      if (!map) return false;
      const hit = pickExplainable(map, e.point, hourScope(useEsau.getState().species)?.noun);
      if (!hit) return false;
      useExplain.getState().show({ ...hit, lngLat: [e.lngLat.lng, e.lngLat.lat] });
      return true;
    },
  );
  useEffect(() => {
    useEsau.getState().setHunter(
      realFix ? { lat: realFix.lngLat[1], lng: realFix.lngLat[0], accuracyM: realFix.accuracy, headingDeg: heading ?? undefined } : null,
    );
  }, [realFix, heading]);
  // Opening a photo pin (new from EXIF, or picked from the list) brings it on screen.
  const selectedPinId = usePhotoPins((s) => s.selectedPinId);
  useEffect(() => {
    const pin = usePhotoPins.getState().pins.find((p) => p.id === selectedPinId);
    if (!map || !pin) return;
    setMode((m) => (m === 'follow' ? 'free' : m));
    flyToPin(map, pin, { aboveSheet: true });
    return () => {
      if (usePhotoPins.getState().selectedPinId === null) recenterOn(map, pin.position);
    };
  }, [map, selectedPinId]);

  const setBasemap = useCallback((b: BasemapId) => {
    setBasemapState(b);
    try {
      localStorage.setItem(BASEMAP_KEY, b);
    } catch {
      /* ignore */
    }
  }, []);

  async function onLocation() {
    const next = nextLocation(mode);
    if (next === 'compass') await compass.start();
    setMode(next);
  }

  // Long-press the location button: jump back to wherever you are, with a fresh reading.
  async function findMe() {
    setMode((m) => (m === 'compass' ? m : 'follow'));
    const here = liveFix ?? (await currentFix());
    if (!here) {
      setNotice('Can\'t find you yet. Check Location is allowed for this site and step into the open.');
      return;
    }
    setFound(here);
    map?.easeTo({ center: here.lngLat, zoom: Math.max(map.getZoom(), 16), duration: 500 });
  }
  const locateHandlers = useLongPress(() => void onLocation(), () => void findMe());

  const onUserMove = useCallback(() => setMode((m) => (m === 'follow' ? 'free' : m)), []);

  // Ask "Did you snag anything?" when the hunter comes back after leaving the app, or stops the tracker.
  const [exitOpen, setExitOpen] = useState(false);
  const wasRecording = useRef(false);
  useEffect(() => {
    if (wasRecording.current && !recording) setExitOpen(true);
    wasRecording.current = recording;
  }, [recording]);
  useEffect(() => {
    const opened = Date.now();
    let left = false;
    const onVis = () => {
      if (document.visibilityState === 'hidden') left = Date.now() - opened > 10 * 60e3 && useEsau.getState().species != null;
      else if (left) {
        left = false;
        setExitOpen(true);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  // Keep the weapon legal for the animal.
  useEffect(() => useWeapon.getState().ensureFor(species), [species]);

  const hasHourBar = hourWanted;
  const problems = [
    gps === 'denied' && 'Location is off. Allow it in your browser settings.',
    gps === 'unavailable' && "Can't get a GPS fix.",
    mode === 'compass' && compass.status === 'denied' && 'Compass access was denied.',
    notice,
  ].filter((m): m is string => !!m);

  return (
    <div className={`app ${hasHourBar ? 'has-hour-bar' : ''}`}>
      <MapView
        basemap={basemap}
        fix={fix}
        heading={heading}
        mode={mode}
        initialCenter={property?.center ?? start?.lngLat ?? FALLBACK}
        initialZoom={property?.zoom ?? (start ? 15 : 12)}
        onReady={setMap}
        onUserMove={onUserMove}
      />

      <AnimalChip />
      <SearchBar map={map} onFly={onUserMove} />

      <div className="top-bar">
        {mode === 'compass' && (
          <div className="bearing-pill" data-testid="bearing">
            {heading == null ? 'Finding heading…' : `${Math.round(heading)}° ${cardinal(heading)}`}
          </div>
        )}
        <GinsengPill map={map} />
        {problems.map((m) => (
          <div key={m} className="status-line" data-testid="status-line">
            {m}
          </div>
        ))}
      </div>

      <AdvisoryBanner />
      <SpotWhyCard />
      <WhatsThisCard />
      <MapKeyCard />
      <RangePill />
      <AnalyzePill map={map} />
      <RouteToggle />
      <TodaysHuntCard map={map} />

      <button className="frost-btn tools-btn" onClick={() => setSheet('tools')} aria-label="Tools">
        <ToolsIcon />
      </button>

      <div className="home-stack">
        <MapKeyButton />
        <NorthButton map={map} />
        <ThreeDButton map={map} />
        <button className="frost-btn" onClick={() => setSheet('layers')} aria-label="Map Layers">
          <LayersIcon />
        </button>
        <button
          className={`frost-btn ${mode !== 'free' ? 'is-on' : ''}`}
          {...locateHandlers}
          aria-label={mode === 'follow' ? 'My location. Tap for compass' : mode === 'compass' ? 'Compass on. Tap to turn off' : 'My location'}
          aria-pressed={mode !== 'free'}
        >
          {mode === 'compass' ? <CompassIcon /> : mode === 'free' ? <LocateIcon /> : <LocateFilledIcon />}
        </button>
      </div>

      <MockChip />
      <HourBar map={map} hunter={mock ?? realFix?.lngLat ?? null} facing={mode === 'compass' && !mock ? heading : null} />
      <LayersSheet
        open={sheet === 'layers'}
        onClose={() => setSheet(null)}
        basemap={basemap}
        onBasemap={setBasemap}
        folders={folders}
        state={layers.state}
        onToggle={layers.toggle}
        onOptions={layers.setOptions}
        onDownload={() => setSheet('offline')}
      />
      <OfflineSheet open={sheet === 'offline'} onClose={() => setSheet(null)} map={map} basemap={basemap} overlays={offlineLayers} />
      <ToolsSheet
        open={sheet === 'tools'}
        onClose={() => setSheet(null)}
        onPhotos={() => setSheet('photos')}
        onSaved={() => setSheet('saved')}
        onCalls={() => setSheet('calls')}
        hasCalls={callsFor(species).length > 0}
        callsHint={callsFor(species).length ? `${CALL_GROUP_TITLE[callsFor(species)[0].species]} calls: how to, credits` : ''}
        onMarkLocation={() => void markMyLocation()}
        onDone={() => setExitOpen(true)}
        onJournal={() => setSheet('journal')}
        onGotOne={() => setSheet('harvest')}
        hasProperty={property !== null}
        onGoProperty={() => {
          if (property && map) map.flyTo({ center: property.center, zoom: property.zoom, bearing: 0, duration: 700 });
        }}
        onSetProperty={() => {
          if (!map) return;
          const c = map.getCenter();
          const next = { ...(property ?? {}), center: [c.lng, c.lat] as LngLat, zoom: Math.min(16, Math.max(14, map.getZoom())) };
          saveProperty(next);
          setProperty(next);
          setNotice('Saved. The app opens on this spot from now on.');
        }}
        onClearProperty={() => {
          clearProperty();
          setProperty(null);
        }}
        hasArea={hasAreaShape}
        hasBoundary={!!property?.boundary}
        onSetBoundary={() => {
          const area = useTools.getState().shapes.find((x) => x.kind === 'area');
          if (!area || area.points.length < 3) return;
          const base = property ?? (map ? { center: [map.getCenter().lng, map.getCenter().lat] as LngLat, zoom: Math.min(16, Math.max(14, map.getZoom())) } : null);
          if (!base) return;
          const next = { ...base, boundary: area.points };
          saveProperty(next);
          setProperty(next);
          setNotice('Boundary saved. Sit spots stay inside it; the land around it still shows where deer come from.');
        }}
        onClearBoundary={() => {
          if (!property) return;
          const { boundary: _drop, ...rest } = property;
          saveProperty(rest);
          setProperty(rest);
        }}
      />
      <JournalSheet open={sheet === 'journal'} onClose={() => setSheet(null)} onReplay={replayAt} onShow={showRoute} />
      <GinsengRulesSheet />
      <GinsengHowToSheet />
      <GinsengGearSheet />
      <CallsSheet open={sheet === 'calls'} onClose={() => setSheet(null)} species={species} />
      <MarksSheet open={sheet === 'saved'} onClose={() => setSheet(null)} map={map} />
      <UndoToast />
      <WaypointSheet />
      <ToolBar />
      <TrackerChip />
      <MoveNudges />
      <PhotosSheet open={sheet === 'photos'} onClose={() => setSheet(null)} />
      <PhotoPinSheet />
      <EsauPanel />
      <ManualPinPrompt />
      <Tutorial />
      <ExitPrompt open={exitOpen} onClose={() => setExitOpen(false)} onHarvest={() => setSheet('harvest')} />
      <HarvestSheet open={sheet === 'harvest'} onClose={() => setSheet(null)} />
    </div>
  );
}
