import type { Structure } from "./types";

export function locationClue(part: Structure) {
  const location = part.metadata.location || "";
  const side = part.laterality;
  if ((side === "left" || side === "right") && !location.toLowerCase().includes(side)) {
    return location + " On the " + side + " side of the body.";
  }
  return location;
}

export function quizOptions(target: Structure, topic: Structure[], lessons: Structure[], count: number) {
  const choices = [target];
  const clue = locationClue(target);
  const labels = new Set([target.name.trim().toLowerCase()]);
  for (const candidate of [...topic, ...lessons]) {
    const label = candidate.name.trim().toLowerCase();
    if (labels.has(label) || locationClue(candidate) === clue) continue;
    choices.push(candidate);
    labels.add(label);
    if (choices.length === count) break;
  }
  return choices.sort((a, b) => a.name.localeCompare(b.name));
}
