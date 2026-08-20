import type { Emitter, OpticalObject, OpticalScene, PlaceableObject } from '../optics';

export type ChapterId = 1 | 2 | 3;

export interface ElementState {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly rotation: number;
  readonly placed?: boolean;
}

export interface EleganceCondition {
  readonly label: string;
  readonly minIntensity?: number;
  readonly maxPlaced?: number;
}

export interface LevelDefinition {
  readonly id: string;
  readonly chapter: ChapterId;
  readonly order: number;
  readonly title: string;
  readonly subtitle: string;
  readonly objective: string;
  readonly accent: number;
  readonly board: { readonly width: number; readonly height: number };
  readonly emitters: readonly Emitter[];
  readonly objects: readonly OpticalObject[];
  readonly inventory: readonly PlaceableObject[];
  readonly parMoves: number;
  readonly parTime?: number;
  readonly hints: readonly [string, string, string];
  readonly tutorial?: readonly string[];
  readonly elegance: EleganceCondition;
  readonly solution: readonly ElementState[];
}

export interface ValidationIssue {
  readonly levelId: string;
  readonly message: string;
}

export function validateLevel(level: LevelDefinition): readonly ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const issue = (message: string): void => {
    issues.push({ levelId: level.id, message });
  };
  if (!/^level-\d{2}$/.test(level.id)) issue('ID must match level-XX.');
  if (!level.title.trim() || !level.objective.trim()) issue('Title and objective are required.');
  if (level.board.width < 480 || level.board.height < 300) issue('Board is too small.');
  if (level.emitters.length === 0) issue('At least one emitter is required.');
  if (!level.objects.some((object) => object.type === 'receiver'))
    issue('At least one receiver is required.');
  if (level.hints.length !== 3 || level.hints.some((hint) => !hint.trim()))
    issue('Exactly three hints are required.');
  if (level.parMoves < 1) issue('Par moves must be positive.');
  const allObjects = [...level.emitters, ...level.objects, ...level.inventory];
  const ids = allObjects.map((object) => object.id);
  if (new Set(ids).size !== ids.length) issue('Object IDs must be unique.');
  for (const state of level.solution) {
    if (
      !level.objects.some((object) => object.id === state.id) &&
      !level.inventory.some((item) => item.id === state.id)
    ) {
      issue(`Solution references unknown object ${state.id}.`);
    }
  }
  return issues;
}

export function validateCampaign(levels: readonly LevelDefinition[]): void {
  const issues = levels.flatMap(validateLevel);
  if (levels.length !== 12)
    issues.push({ levelId: 'campaign', message: 'Campaign must contain 12 levels.' });
  if (new Set(levels.map((level) => level.order)).size !== levels.length) {
    issues.push({ levelId: 'campaign', message: 'Level order values must be unique.' });
  }
  if (issues.length > 0) {
    throw new Error(issues.map((entry) => `[${entry.levelId}] ${entry.message}`).join('\n'));
  }
}

function withState(object: OpticalObject, state: ElementState): OpticalObject {
  if (object.type === 'mirror' || object.type === 'prism' || object.type === 'lens') {
    return { ...object, x: state.x, y: state.y, rotation: state.rotation };
  }
  return object;
}

export function sceneForLevel(
  level: LevelDefinition,
  states: readonly ElementState[] = [],
): OpticalScene {
  const stateById = new Map(states.map((state) => [state.id, state]));
  const initialObjects = level.objects
    .filter((object) => stateById.get(object.id)?.placed !== false)
    .map((object) => {
      const state = stateById.get(object.id);
      return state ? withState(object, state) : object;
    });
  const inventoryObjects = level.inventory.flatMap((object) => {
    const state = stateById.get(object.id);
    return state?.placed ? [withState(object, state)] : [];
  });
  return {
    board: level.board,
    emitters: level.emitters,
    objects: [...initialObjects, ...inventoryObjects],
  };
}
