// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { distance, type LngLat } from '../../map/geo';
import { _resetToolsDbForTests } from '../db';
import { _resetDbForTests } from '../../photos/photoDb';
import { ACTIVE_HUNT_KEY, GAP_MS, segmentsOf } from '../hunt';
import { useTools } from '../store';

const A: LngLat = [-85.3, 37.6];
const at = (m: number): LngLat => [A[0], A[1] + m / 111195];
const fix = (m: number, time: number, accuracy = 5) => ({ lngLat: at(m), accuracy, altitude: 200 + m / 10, time });

beforeEach(async () => {
  await _resetToolsDbForTests();
  await _resetDbForTests();
  localStorage.clear();
  useTools.setState({ loaded: false, waypoints: [], shapes: [], tracks: [], mode: 'none', draft: [], selectedWaypointId: null, recording: null });
});

describe('a hunt that survives the app closing', () => {
  it('saves the running hunt on this phone and brings it back after a reload', async () => {
    const t0 = Date.now();
    useTools.getState().startTrack();
    useTools.getState().addFix(fix(0, t0));
    useTools.getState().addFix(fix(20, t0 + 10_000));
    expect(localStorage.getItem(ACTIVE_HUNT_KEY)).toBeTruthy();

    useTools.setState({ recording: null }); // the app was closed: memory gone
    await useTools.getState().load();
    const rec = useTools.getState().recording;
    expect(rec).not.toBeNull();
    expect(rec!.points).toHaveLength(2);
    expect(rec!.points[1].altitude).toBeCloseTo(202);
  });

  it('forgets the saved hunt once it is ended', async () => {
    const t0 = Date.now();
    useTools.getState().startTrack();
    useTools.getState().addFix(fix(0, t0));
    useTools.getState().addFix(fix(30, t0 + 20_000));
    await useTools.getState().stopTrack();
    expect(localStorage.getItem(ACTIVE_HUNT_KEY)).toBeNull();
    await useTools.getState().load();
    expect(useTools.getState().recording).toBeNull();
  });

  it('ends a hunt with no route without leaving it saved', async () => {
    useTools.getState().startTrack();
    expect(await useTools.getState().stopTrack()).toBeNull();
    expect(localStorage.getItem(ACTIVE_HUNT_KEY)).toBeNull();
  });

  it('never fills a gap: the first fix after a silence starts a new piece and adds no distance', async () => {
    const t0 = Date.now();
    useTools.getState().startTrack();
    useTools.getState().addFix(fix(0, t0));
    useTools.getState().addFix(fix(30, t0 + 10_000));
    // phone locked for 40 minutes, hunter walked 500 m
    useTools.getState().addFix(fix(530, t0 + 10_000 + 40 * 60_000));
    useTools.getState().addFix(fix(560, t0 + 20_000 + 40 * 60_000));
    const rec = useTools.getState().recording!;
    expect(rec.points[2].gap).toBe(true);
    expect(rec.points[3].gap).toBeFalsy();
    expect(rec.distance).toBeCloseTo(60, -1); // 30 + 30, not 560

    const track = (await useTools.getState().stopTrack())!;
    expect(track.distance).toBeCloseTo(60, -1);
    expect(track.gapCount).toBe(1);
    expect(segmentsOf(track.points)).toHaveLength(2);
  });

  it('a short pause between fixes is not a gap', () => {
    const t0 = Date.now();
    useTools.getState().startTrack();
    useTools.getState().addFix(fix(0, t0));
    useTools.getState().addFix(fix(20, t0 + GAP_MS - 1000));
    expect(useTools.getState().recording!.points[1].gap).toBeFalsy();
  });

  it('standing still keeps the hunt alive (no false gap) even though jitter points are skipped', () => {
    const t0 = Date.now();
    useTools.getState().startTrack();
    useTools.getState().addFix(fix(0, t0));
    for (let i = 1; i <= 10; i++) useTools.getState().addFix(fix(1, t0 + i * 30_000));
    useTools.getState().addFix(fix(25, t0 + 11 * 30_000));
    expect(useTools.getState().recording!.points.at(-1)!.gap).toBeFalsy();
  });

  it('starting a hunt records when it began even if the first fix is slow', () => {
    const before = Date.now();
    useTools.getState().startTrack();
    expect(useTools.getState().recording!.startedAt).toBeGreaterThanOrEqual(before);
  });
});

describe('segmentsOf', () => {
  it('splits at gaps', () => {
    const pts = [0, 1, 2, 3].map((i) => ({ lngLat: at(i * 10), time: i, altitude: null, gap: i === 2 ? true : undefined }));
    const segs = segmentsOf(pts);
    expect(segs.map((s) => s.length)).toEqual([2, 2]);
    expect(distance(segs[0][0], segs[1][1])).toBeGreaterThan(0);
  });
});
