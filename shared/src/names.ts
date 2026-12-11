/** Gentle generated names for guests, only ever shown between friends. */
const QUALITIES = [
  'Quiet', 'Gentle', 'Wandering', 'Sleepy', 'Curious', 'Drifting', 'Patient', 'Little', 'Soft', 'Distant',
  'Hidden', 'Velvet', 'Morning', 'Evening', 'Silver', 'Amber', 'Lavender', 'Paper', 'Hazy', 'Kind',
];
const THINGS = [
  'Heron', 'Lantern', 'Comet', 'Moth', 'Fern', 'Harbor', 'Pebble', 'Willow', 'Sparrow', 'Tide',
  'Meadow', 'Ember', 'Cloud', 'Otter', 'Lily', 'Orbit', 'Kite', 'Thistle', 'Wren', 'Breeze',
];

export function randomName(rand: () => number = Math.random): string {
  const q = QUALITIES[Math.floor(rand() * QUALITIES.length)]!;
  const t = THINGS[Math.floor(rand() * THINGS.length)]!;
  return `${q} ${t}`;
}
