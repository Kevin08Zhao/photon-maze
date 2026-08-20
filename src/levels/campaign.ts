import type {
  Emitter,
  Lens,
  Mirror,
  OpticalObject,
  PlaceableObject,
  Prism,
  Receiver,
} from '../optics';
import { validateCampaign, type ElementState, type LevelDefinition } from './schema';

const BOARD = { width: 960, height: 540 } as const;
const RED = 0xff4f71;
const GREEN = 0x58e998;
const BLUE = 0x48a9ff;
const GOLD = 0xffc86a;

const emitter = (
  id: string,
  x: number,
  y: number,
  rotation: number,
  spectrum: Emitter['spectrum'],
  rayCount = 1,
  raySpacing = 14,
): Emitter => ({
  id,
  type: 'emitter',
  x,
  y,
  rotation,
  spectrum,
  intensity: 1,
  rayCount,
  raySpacing,
});

const receiver = (
  id: string,
  x: number,
  y: number,
  band: 'red' | 'green' | 'blue',
  radius = 18,
  threshold = 0.78,
): Receiver => ({
  id,
  type: 'receiver',
  x,
  y,
  radius,
  requirement: { [band]: threshold, minTotal: threshold },
});

const mirror = (
  id: string,
  x: number,
  y: number,
  rotation: number,
  movable = true,
  length = 130,
): Mirror => ({
  id,
  type: 'mirror',
  x,
  y,
  rotation,
  length,
  movable,
});

const prism = (
  id: string,
  x: number,
  y: number,
  rotation: number,
  movable = true,
  size = 74,
): Prism => ({
  id,
  type: 'prism',
  x,
  y,
  rotation,
  size,
  movable,
});

const lens = (
  id: string,
  x: number,
  y: number,
  rotation: number,
  focalLength: number,
  movable = true,
  length = 160,
): Lens => ({ id, type: 'lens', x, y, rotation, focalLength, length, movable });

const wall = (id: string, x: number, y: number, width: number, height: number): OpticalObject => ({
  id,
  type: 'wall',
  x,
  y,
  width,
  height,
});

const level = (definition: LevelDefinition): LevelDefinition => definition;
const state = (
  id: string,
  x: number,
  y: number,
  rotation: number,
  placed = true,
): ElementState => ({
  id,
  x,
  y,
  rotation,
  placed,
});

export const CAMPAIGN: readonly LevelDefinition[] = [
  level({
    id: 'level-01',
    chapter: 1,
    order: 1,
    title: 'First Light',
    subtitle: 'Reflection begins with one clean turn.',
    objective: 'Rotate the mirror to guide the red beam into the receiver.',
    accent: RED,
    board: BOARD,
    emitters: [emitter('e1', 90, 270, 0, ['red'])],
    objects: [mirror('m1', 470, 270, 0), receiver('r1', 470, 455, 'red', 22)],
    inventory: [],
    parMoves: 1,
    hints: [
      'A mirror sends light away at the same angle it arrives.',
      'The receiver is directly below the mirror.',
      'Turn the mirror to a 45° diagonal.',
    ],
    tutorial: [
      'Select the mirror.',
      'Rotate with Q / E, the mouse wheel, or the touch controls.',
      'Hold the beam steady when the receiver blooms.',
    ],
    elegance: { label: 'Keep at least 95% beam intensity.', minIntensity: 0.95 },
    solution: [state('m1', 470, 270, Math.PI / 4)],
  }),
  level({
    id: 'level-02',
    chapter: 1,
    order: 2,
    title: 'Around the Corner',
    subtitle: 'Bring an instrument onto the bench.',
    objective: 'Place one mirror to turn the beam upward.',
    accent: RED,
    board: BOARD,
    emitters: [emitter('e2', 90, 340, 0, ['red'])],
    objects: [receiver('r2', 470, 110, 'red', 24)],
    inventory: [mirror('m2', 0, 0, 0)],
    parMoves: 2,
    hints: [
      'The beam needs a single corner.',
      'Place the mirror directly beneath the receiver.',
      'Set the mirror near (470, 340) on a −45° diagonal.',
    ],
    elegance: { label: 'Use only the provided mirror.', maxPlaced: 1 },
    solution: [state('m2', 470, 340, -Math.PI / 4)],
  }),
  level({
    id: 'level-03',
    chapter: 1,
    order: 3,
    title: 'Double Bounce',
    subtitle: 'Two reflections, one continuous idea.',
    objective: 'Use both mirrors to carry the beam to the right-hand receiver.',
    accent: RED,
    board: BOARD,
    emitters: [emitter('e3', 80, 140, 0, ['red'])],
    objects: [
      mirror('m3a', 320, 140, 0.12),
      mirror('m3b', 320, 400, -0.2),
      receiver('r3', 820, 400, 'red', 22),
    ],
    inventory: [],
    parMoves: 2,
    hints: [
      'Build a path with two right-angle turns.',
      'Send the first reflection down, then the second right.',
      'Both mirror faces should share a 45° diagonal.',
    ],
    elegance: { label: 'Finish in two optical moves.' },
    solution: [state('m3a', 320, 140, Math.PI / 4), state('m3b', 320, 400, Math.PI / 4)],
  }),
  level({
    id: 'level-04',
    chapter: 1,
    order: 4,
    title: 'Narrow Passage',
    subtitle: 'Thread light through a quiet corridor.',
    objective: 'Reflect around the wall and through the upper passage.',
    accent: RED,
    board: BOARD,
    emitters: [emitter('e4', 80, 430, 0, ['red'])],
    objects: [
      mirror('m4a', 280, 430, 0.1),
      mirror('m4b', 280, 100, 0.2),
      wall('w4a', 510, 330, 34, 420),
      receiver('r4', 820, 100, 'red', 20),
    ],
    inventory: [],
    parMoves: 2,
    hints: [
      'The wall cannot absorb a path that goes around its top.',
      'Make a vertical segment on the left, then a horizontal segment above.',
      'Use −45° at the lower mirror and +45° at the upper mirror.',
    ],
    elegance: { label: 'Clear the wall without extra placement.' },
    solution: [state('m4a', 280, 430, -Math.PI / 4), state('m4b', 280, 100, -Math.PI / 4)],
  }),
  level({
    id: 'level-05',
    chapter: 2,
    order: 5,
    title: 'Glass Path',
    subtitle: 'Light changes course inside matter.',
    objective: 'Rotate the prism so the red beam bends into the lower receiver.',
    accent: GREEN,
    board: BOARD,
    emitters: [emitter('e5', 80, 270, 0, ['red'])],
    objects: [prism('p5', 390, 270, -0.3), receiver('r5', 680, 480, 'red', 18, 0.28)],
    inventory: [],
    parMoves: 1,
    hints: [
      'A prism bends at both entry and exit surfaces.',
      'Aim the prism point slightly clockwise from vertical.',
      'Rotate the prism to about 10°.',
    ],
    elegance: { label: 'Retain at least 90% intensity.', minIntensity: 0.9 },
    solution: [state('p5', 390, 270, 0.18)],
  }),
  level({
    id: 'level-06',
    chapter: 2,
    order: 6,
    title: 'Spectrum',
    subtitle: 'One white beam, three readable paths.',
    objective: 'Disperse white light so red, green, and blue each reach their receiver.',
    accent: GREEN,
    board: BOARD,
    emitters: [emitter('e6', 80, 270, 0, ['red', 'green', 'blue'])],
    objects: [
      prism('p6', 390, 270, -0.2),
      receiver('r6r', 681, 480, 'red', 10, 0.27),
      receiver('r6g', 654, 480, 'green', 10, 0.27),
      receiver('r6b', 620, 480, 'blue', 10, 0.27),
    ],
    inventory: [],
    parMoves: 1,
    hints: [
      'Blue bends more than green; red bends least.',
      'Look for three separated paths below the prism.',
      'Set the prism near 10° and align all three receiver channels.',
    ],
    elegance: { label: 'Activate all channels simultaneously.' },
    solution: [state('p6', 390, 270, 0.18)],
  }),
  level({
    id: 'level-07',
    chapter: 2,
    order: 7,
    title: 'Total Return',
    subtitle: 'Glass can become its own mirror.',
    objective: 'Use internal reflection to return the blue beam toward the target.',
    accent: GREEN,
    board: BOARD,
    emitters: [emitter('e7', 80, 270, 0, ['blue'])],
    objects: [prism('p7', 390, 270, 0.2), receiver('r7', 505, 480, 'blue', 20, 0.88)],
    inventory: [],
    parMoves: 1,
    hints: [
      'At a steep internal angle, light reflects instead of escaping.',
      'Seek a path with three contacts on the glass.',
      'Rotate the prism to about −22°.',
    ],
    elegance: { label: 'Use total internal reflection once.' },
    solution: [state('p7', 390, 270, -0.38)],
  }),
  level({
    id: 'level-08',
    chapter: 2,
    order: 8,
    title: 'Color Gate',
    subtitle: 'Route one spectral branch after dispersion.',
    objective: 'Disperse the beam, then reflect red while green and blue continue.',
    accent: GREEN,
    board: BOARD,
    emitters: [emitter('e8', 80, 270, 0, ['red', 'green', 'blue'])],
    objects: [
      prism('p8', 390, 270, -0.2),
      mirror('m8', 642, 450, -0.1, true, 30),
      receiver('r8r', 835, 450, 'red', 16, 0.25),
      receiver('r8g', 654, 480, 'green', 10, 0.25),
      receiver('r8b', 620, 480, 'blue', 10, 0.25),
    ],
    inventory: [],
    parMoves: 2,
    hints: [
      'Separate first; route only after the colors have space.',
      'The tiny mirror belongs on the uppermost red branch.',
      'Set the prism near 10° and the mirror near 19°.',
    ],
    elegance: { label: 'Use one clean reflection.' },
    solution: [state('p8', 390, 270, 0.18), state('m8', 642, 450, 0.325)],
  }),
  level({
    id: 'level-09',
    chapter: 3,
    order: 9,
    title: 'Convergence',
    subtitle: 'A family of rays shares one destination.',
    objective: 'Use the convex lens to focus the blue ray bundle.',
    accent: BLUE,
    board: BOARD,
    emitters: [emitter('e9', 80, 270, 0, ['blue'], 3, 28)],
    objects: [lens('l9', 420, 350, 0.25, 180), receiver('r9', 600, 270, 'blue', 18, 0.8)],
    inventory: [],
    parMoves: 1,
    hints: [
      'A convex lens turns parallel rays toward its far focal point.',
      'Center the lens on the bundle and make it vertical.',
      'Set its optical axis to 0°.',
    ],
    elegance: { label: 'Focus all three rays.', minIntensity: 0.9 },
    solution: [state('l9', 420, 270, 0)],
  }),
  level({
    id: 'level-10',
    chapter: 3,
    order: 10,
    title: 'Divergence',
    subtitle: 'A negative focus opens another route.',
    objective: 'Offset the concave lens to spread the beam into the lower receiver.',
    accent: BLUE,
    board: BOARD,
    emitters: [emitter('e10', 80, 270, 0, ['blue'])],
    objects: [
      lens('l10', 400, 270, 0.3, -180),
      wall('w10', 540, 250, 30, 34),
      receiver('r10', 720, 324, 'blue', 22, 0.9),
    ],
    inventory: [],
    parMoves: 2,
    hints: [
      'A concave lens pushes an off-center ray away from its axis.',
      'Move the lens axis slightly above the incoming beam.',
      'Place its center near (400, 240) at 0°.',
    ],
    elegance: { label: 'Clear the absorber with one lens.' },
    solution: [state('l10', 400, 240, 0)],
  }),
  level({
    id: 'level-11',
    chapter: 3,
    order: 11,
    title: 'Chromatic Relay',
    subtitle: 'Three instruments perform as one system.',
    objective: 'Complete the mirror, prism, and lens paths at the same time.',
    accent: BLUE,
    board: BOARD,
    emitters: [
      emitter('e11r', 70, 100, 0, ['red']),
      emitter('e11g', 70, 260, 0, ['green']),
      emitter('e11b', 70, 430, 0, ['blue'], 3, 18),
    ],
    objects: [
      mirror('m11', 280, 100, 0.1),
      receiver('r11r', 280, 195, 'red', 18, 0.9),
      prism('p11', 420, 260, -0.2),
      receiver('r11g', 700, 470, 'green', 22, 0.27),
      lens('l11', 420, 430, 0.25, 170),
      receiver('r11b', 590, 430, 'blue', 16, 0.8),
    ],
    inventory: [],
    parMoves: 3,
    hints: [
      'Treat each colored lane as its own experiment.',
      'Solve reflection, then refraction, then focusing.',
      'Use mirror 45°, prism 10°, and a vertical lens.',
    ],
    elegance: { label: 'Resolve all three paths in three moves.' },
    solution: [
      state('m11', 280, 100, Math.PI / 4),
      state('p11', 420, 260, 0.18),
      state('l11', 420, 430, 0),
    ],
  }),
  level({
    id: 'level-12',
    chapter: 3,
    order: 12,
    title: 'The Photon Maze',
    subtitle: 'Every principle, held in balance.',
    objective: 'Synchronize reflection, refraction, convergence, and divergence.',
    accent: GOLD,
    board: BOARD,
    emitters: [
      emitter('e12r', 60, 90, 0, ['red']),
      emitter('e12g', 60, 235, 0, ['green']),
      emitter('e12b', 60, 390, 0, ['blue'], 3, 16),
      emitter('e12d', 60, 490, 0, ['blue']),
    ],
    objects: [
      mirror('m12', 245, 90, 0.15),
      receiver('r12r', 245, 178, 'red', 16, 0.9),
      prism('p12', 380, 235, -0.2),
      receiver('r12g', 670, 450, 'green', 22, 0.27),
      lens('l12c', 390, 390, 0.2, 160),
      receiver('r12c', 550, 390, 'blue', 15, 0.8),
      lens('l12d', 390, 470, -0.2, -170),
      receiver('r12d', 650, 536, 'blue', 16, 0.9),
    ],
    inventory: [],
    parMoves: 5,
    hints: [
      'Solve the four optical ideas independently, then stabilize them together.',
      'The lower concave lens must sit above its incoming ray.',
      'Use 45° mirror, 10° prism, vertical convex lens, and a concave center near y=460.',
    ],
    elegance: { label: 'Maintain every receiver together for the full hold.' },
    solution: [
      state('m12', 245, 90, Math.PI / 4),
      state('p12', 380, 235, 0.18),
      state('l12c', 390, 390, 0),
      state('l12d', 390, 460, 0),
    ],
  }),
] as const;

validateCampaign(CAMPAIGN);

export const CHAPTERS = [
  { id: 1, title: 'Reflection', subtitle: 'Control direction.' },
  { id: 2, title: 'Refraction', subtitle: 'Enter the glass.' },
  { id: 3, title: 'Focus', subtitle: 'Shape the field.' },
] as const;

export function getLevel(levelId: string): LevelDefinition {
  return CAMPAIGN.find((entry) => entry.id === levelId) ?? CAMPAIGN[0]!;
}

export function objectTemplate(level: LevelDefinition, id: string): PlaceableObject | undefined {
  const object = [...level.objects, ...level.inventory].find((entry) => entry.id === id);
  return object?.type === 'mirror' || object?.type === 'prism' || object?.type === 'lens'
    ? object
    : undefined;
}
