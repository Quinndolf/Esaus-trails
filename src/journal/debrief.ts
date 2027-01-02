import type { SpeciesId } from "../esau/types";
import type { Weapon } from "../model/sitSpots";
import type { Analysis, Crossing, WalkIn } from "./analyze";

const COMPASS = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"];
const compass = (deg: number) => COMPASS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];

/** Plain, short lines in Esau's voice. Built from the hunter's own track on the phone; nothing leaves it. */
export function debriefLines(a: Analysis, ctx: { species: SpeciesId; weapon: Weapon | null }, crossings: Crossing[], scentChecked = true, walk: WalkIn | null = null): string[] {
  const lines = [`You covered ${Math.round(a.distanceYd).toLocaleString()} yd in ${Math.round(a.durationMin)} minutes.`];
  if (walk) {
    const when = new Date(walk.at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
    const head = `You set out at ${when} and walked ${walk.yards} yd ${compass(walk.headingDeg)} to your first sit.`;
    lines.push(walk.scentAhead === true ? `${head} The wind was carrying your scent ahead of you the whole way in. Next time come in with it crossing or at your back.` : head);
  }
  const longest = [...a.sits].sort((x, y) => y.minutes - x.minutes)[0];
  if (longest) lines.push(`Your longest sit was ${Math.round(longest.minutes)} minutes. Good..`);
  else if (a.durationMin > 30) lines.push("You never sat more than a few minutes. Next time pick a spot and give it half an hour.");
  if (!scentChecked) lines.push("No scent check this time: I need wind and a bed or trail mark to check it.");
  else if (crossings.length === 0) lines.push("Clean walk. Your scent never drifted onto a bed or trail we know about.");
  for (const c of crossings) {
    lines.push(`Wind put your scent on a ${c.what} ${c.yards} yd away. Come in from the other side next time so your scent stays off it.`);
  }
  return lines;
}
