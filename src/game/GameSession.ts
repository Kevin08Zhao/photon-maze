import {
  allReceiversSatisfied,
  traceScene,
  type PlaceableObject,
  type TraceResult,
} from '../optics';
import type { LevelDefinition, ElementState } from '../levels/schema';
import { sceneForLevel } from '../levels/schema';

interface HistoryEntry {
  readonly before: readonly ElementState[];
  readonly after: readonly ElementState[];
}

export interface SessionSnapshot {
  readonly level: LevelDefinition;
  readonly states: readonly ElementState[];
  readonly trace: TraceResult;
  readonly moves: number;
  readonly selectedId: string | null;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly elapsedMs: number;
}

const copyStates = (states: readonly ElementState[]): ElementState[] =>
  states.map((state) => ({ ...state }));

export class GameSession {
  private states: ElementState[];
  private readonly initialStates: ElementState[];
  private trace: TraceResult;
  private moves = 0;
  private selectedId: string | null = null;
  private history: HistoryEntry[] = [];
  private future: HistoryEntry[] = [];
  private changeStart: ElementState[] | null = null;
  private startedAt = performance.now();
  private pausedAt: number | null = null;
  private pausedTotal = 0;
  private readonly listeners = new Set<(snapshot: SessionSnapshot) => void>();

  public constructor(
    public readonly level: LevelDefinition,
    private readonly snapGrid: boolean,
  ) {
    this.initialStates = [
      ...level.objects.flatMap((object) =>
        (object.type === 'mirror' || object.type === 'prism' || object.type === 'lens') &&
        object.movable
          ? [{ id: object.id, x: object.x, y: object.y, rotation: object.rotation, placed: true }]
          : [],
      ),
      ...level.inventory.map((object) => ({
        id: object.id,
        x: object.x,
        y: object.y,
        rotation: object.rotation,
        placed: false,
      })),
    ];
    this.states = copyStates(this.initialStates);
    this.trace = traceScene(sceneForLevel(level, this.states));
  }

  public subscribe(listener: (snapshot: SessionSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.snapshot());
    return () => this.listeners.delete(listener);
  }

  public snapshot(): SessionSnapshot {
    const now = this.pausedAt ?? performance.now();
    return {
      level: this.level,
      states: copyStates(this.states),
      trace: this.trace,
      moves: this.moves,
      selectedId: this.selectedId,
      canUndo: this.history.length > 0,
      canRedo: this.future.length > 0,
      elapsedMs: Math.max(0, now - this.startedAt - this.pausedTotal),
    };
  }

  public beginChange(id: string): void {
    this.selectedId = id;
    this.changeStart = copyStates(this.states);
    this.emit();
  }

  public updateElement(
    id: string,
    patch: Partial<Pick<ElementState, 'x' | 'y' | 'rotation' | 'placed'>>,
  ): boolean {
    const index = this.states.findIndex((state) => state.id === id);
    if (index < 0) return false;
    const current = this.states[index]!;
    let x = patch.x ?? current.x;
    let y = patch.y ?? current.y;
    if (this.snapGrid && (patch.x !== undefined || patch.y !== undefined)) {
      x = Math.round(x / 5) * 5;
      y = Math.round(y / 5) * 5;
    }
    if ((patch.placed ?? current.placed) && !this.isValidPlacement(id, x, y)) return false;
    this.states[index] = { ...current, ...patch, x, y };
    this.retrace();
    return true;
  }

  public commitChange(): boolean {
    if (!this.changeStart) return false;
    const before = this.changeStart;
    this.changeStart = null;
    if (JSON.stringify(before) === JSON.stringify(this.states)) return false;
    this.history.push({ before, after: copyStates(this.states) });
    this.history = this.history.slice(-60);
    this.future = [];
    this.moves += 1;
    this.emit();
    return true;
  }

  public cancelChange(): void {
    if (this.changeStart) this.states = this.changeStart;
    this.changeStart = null;
    this.retrace();
  }

  public select(id: string | null): void {
    this.selectedId = id;
    this.emit();
  }

  public rotateSelected(delta: number, snapTo15 = false): boolean {
    if (!this.selectedId) return false;
    const current = this.states.find((state) => state.id === this.selectedId);
    if (!current?.placed) return false;
    this.beginChange(this.selectedId);
    const next = snapTo15
      ? Math.round((current.rotation + delta) / (Math.PI / 12)) * (Math.PI / 12)
      : current.rotation + delta;
    this.updateElement(this.selectedId, { rotation: next });
    return this.commitChange();
  }

  public nudgeSelected(dx: number, dy: number): boolean {
    if (!this.selectedId) return false;
    const current = this.states.find((state) => state.id === this.selectedId);
    if (!current?.placed) return false;
    this.beginChange(this.selectedId);
    if (!this.updateElement(this.selectedId, { x: current.x + dx, y: current.y + dy })) {
      this.cancelChange();
      return false;
    }
    return this.commitChange();
  }

  public placeFromInventory(id: string): boolean {
    const template = this.level.inventory.find((object) => object.id === id);
    if (!template) return false;
    const spots = [
      [480, 270],
      [360, 270],
      [600, 270],
      [480, 160],
      [480, 380],
    ] as const;
    for (const [x, y] of spots) {
      this.beginChange(id);
      if (this.updateElement(id, { x, y, rotation: template.rotation, placed: true })) {
        this.commitChange();
        return true;
      }
      this.cancelChange();
    }
    return false;
  }

  public returnSelected(): boolean {
    if (!this.selectedId || !this.level.inventory.some((item) => item.id === this.selectedId))
      return false;
    this.beginChange(this.selectedId);
    this.updateElement(this.selectedId, { placed: false });
    const changed = this.commitChange();
    this.selectedId = null;
    this.emit();
    return changed;
  }

  public undo(): boolean {
    const entry = this.history.pop();
    if (!entry) return false;
    this.states = copyStates(entry.before);
    this.future.push(entry);
    this.moves = Math.max(0, this.moves - 1);
    this.retrace();
    return true;
  }

  public redo(): boolean {
    const entry = this.future.pop();
    if (!entry) return false;
    this.states = copyStates(entry.after);
    this.history.push(entry);
    this.moves += 1;
    this.retrace();
    return true;
  }

  public reset(): void {
    this.states = copyStates(this.initialStates);
    this.history = [];
    this.future = [];
    this.moves = 0;
    this.selectedId = null;
    this.startedAt = performance.now();
    this.pausedTotal = 0;
    this.pausedAt = null;
    this.retrace();
  }

  public applyAuthoredSolution(): void {
    this.states = copyStates(this.level.solution);
    for (const initial of this.initialStates) {
      if (!this.states.some((state) => state.id === initial.id)) this.states.push(initial);
    }
    this.moves = this.level.parMoves;
    this.retrace();
  }

  public isSolved(): boolean {
    return allReceiversSatisfied(this.trace);
  }

  public pause(paused: boolean): void {
    if (paused && this.pausedAt === null) this.pausedAt = performance.now();
    if (!paused && this.pausedAt !== null) {
      this.pausedTotal += performance.now() - this.pausedAt;
      this.pausedAt = null;
    }
  }

  private templateFor(id: string): PlaceableObject | undefined {
    const object = [...this.level.objects, ...this.level.inventory].find((item) => item.id === id);
    return object?.type === 'mirror' || object?.type === 'prism' || object?.type === 'lens'
      ? object
      : undefined;
  }

  private isValidPlacement(id: string, x: number, y: number): boolean {
    const template = this.templateFor(id);
    if (!template) return false;
    const radius = template.type === 'prism' ? template.size * 0.7 : template.length * 0.3;
    if (
      x - radius < 12 ||
      y - radius < 12 ||
      x + radius > this.level.board.width - 12 ||
      y + radius > this.level.board.height - 12
    )
      return false;
    const solids = [
      ...this.level.emitters.map((item) => ({ id: item.id, x: item.x, y: item.y, radius: 32 })),
      ...this.level.objects.flatMap((item) => {
        if (item.id === id) return [];
        if (item.type === 'receiver')
          return [{ id: item.id, x: item.x, y: item.y, radius: item.radius + 18 }];
        if (item.type === 'wall' || item.type === 'absorber')
          return [
            { id: item.id, x: item.x, y: item.y, radius: Math.hypot(item.width, item.height) / 2 },
          ];
        const state = this.states.find((entry) => entry.id === item.id);
        if (!state?.placed) return [];
        return [
          {
            id: item.id,
            x: state.x,
            y: state.y,
            radius:
              item.type === 'prism' ? item.size * 0.55 : 'length' in item ? item.length * 0.22 : 30,
          },
        ];
      }),
    ];
    return !solids.some((solid) => Math.hypot(x - solid.x, y - solid.y) < radius + solid.radius);
  }

  private retrace(): void {
    this.trace = traceScene(sceneForLevel(this.level, this.states));
    this.emit();
  }

  private emit(): void {
    const snapshot = this.snapshot();
    for (const listener of this.listeners) listener(snapshot);
  }
}
