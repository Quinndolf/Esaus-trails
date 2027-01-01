/**
 * How the rut bends whitetail movement. Numbers are conservative readings of the GPS-collar work in
 * the whitetail knowledge file: buck movement in daylight goes over 40% in the rut (msu20), bucks cover
 * ~2,000 yd a day instead of ~1,500, and they cruise funnels (saddles, ridge links) downwind of doe
 * bedding while skipping the worn doe trails. Peak breeding is lockdown: a buck tends one doe in small cover.
 * Phase ids are the ones `whitetailPhase` returns.
 */
export interface RutEffect {
  /** Multiplies time spent moving. 1 = no change. */
  moving: number;
  /** Least share of the hour deer spend moving, even at midday. 0 = none. */
  middayFloor: number;
  /** Extra pull (0-1) on saddles and funnels while moving. */
  funnel: number;
  /** One plain sentence for Esau, or null outside the rut. */
  line: string | null;
}

const NONE: RutEffect = { moving: 1, middayFloor: 0, funnel: 0, line: null };

const BY_PHASE: Record<string, RutEffect> = {
  'pre-rut': { moving: 1.15, middayFloor: 0.14, funnel: 0.1, line: 'Pre-rut. Bucks are working scrapes and rubs and start to move in daylight.' },
  'seeking and chasing': {
    moving: 1.4,
    middayFloor: 0.3,
    funnel: 0.35,
    line: 'Bucks are cruising for does, even at midday. Watch saddles and narrow links downwind of doe bedding.',
  },
  'peak breeding': {
    moving: 1.05,
    middayFloor: 0.12,
    funnel: 0.2,
    line: 'Peak breeding. Bucks are tending does in small, odd cover, so sightings are spotty. Stay put and watch funnels.',
  },
  'post-rut': { moving: 0.85, middayFloor: 0, funnel: 0, line: 'Post-rut. Bucks are worn down and back on food near thick cover. Evening food is the play.' },
  'second rut': { moving: 1.15, middayFloor: 0.14, funnel: 0.15, line: 'Second rut. Unbred does are cycling, so a short burst of buck movement around doe groups and food.' },
};

export function rutEffect(phaseId: string): RutEffect {
  return BY_PHASE[phaseId] ?? NONE;
}
