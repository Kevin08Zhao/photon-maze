import Phaser from 'phaser';
import {
  BAND_COLORS,
  lensEndpoints,
  mirrorEndpoints,
  prismVertices,
  rectVertices,
} from '../../optics';
import type { Lens, Mirror, OpticalObject, Prism, Receiver } from '../../optics';
import { sceneForLevel } from '../../levels/schema';
import type { GameSession, SessionSnapshot } from '../GameSession';

interface DragState {
  readonly id: string;
  readonly mode: 'move' | 'rotate';
  readonly offsetX: number;
  readonly offsetY: number;
  readonly pointerAngle: number;
  readonly objectRotation: number;
}

const palette = {
  grid: 0x153047,
  cyan: 0x5debf2,
  cyanDim: 0x2d8795,
  metal: 0x293746,
  metalEdge: 0x7f9aad,
  glass: 0x2f8ea4,
  wall: 0x121e2b,
  wallEdge: 0x31485d,
  gold: 0xffc867,
  danger: 0xff6b6b,
  text: '#cfe6f5',
} as const;

export interface LabSceneCallbacks {
  readonly onSelection: (id: string | null) => void;
  readonly onTransformCommitted: (valid: boolean) => void;
}

export class LabScene extends Phaser.Scene {
  private boardGraphics!: Phaser.GameObjects.Graphics;
  private glowGraphics!: Phaser.GameObjects.Graphics;
  private beamGraphics!: Phaser.GameObjects.Graphics;
  private coreGraphics!: Phaser.GameObjects.Graphics;
  private objectGraphics!: Phaser.GameObjects.Graphics;
  private overlayGraphics!: Phaser.GameObjects.Graphics;
  private snapshot: SessionSnapshot;
  private drag: DragState | null = null;
  private validDrag = true;
  private readonly labels: Phaser.GameObjects.Text[] = [];
  private readonly unsubscribe: () => void;
  private readonly debugMode: boolean;

  public constructor(
    private readonly session: GameSession,
    private readonly callbacks: LabSceneCallbacks,
  ) {
    super({ key: 'LabScene' });
    this.snapshot = session.snapshot();
    this.debugMode = new URLSearchParams(location.search).get('debug') === '1';
    this.unsubscribe = session.subscribe((snapshot) => {
      this.snapshot = snapshot;
      if (this.sys.isActive()) this.redraw();
    });
  }

  public create(): void {
    this.boardGraphics = this.add.graphics();
    this.glowGraphics = this.add.graphics();
    this.beamGraphics = this.add.graphics();
    this.coreGraphics = this.add.graphics();
    this.objectGraphics = this.add.graphics();
    this.overlayGraphics = this.add.graphics();
    this.glowGraphics.setBlendMode(Phaser.BlendModes.ADD);
    this.beamGraphics.setBlendMode(Phaser.BlendModes.ADD);
    this.coreGraphics.setBlendMode(Phaser.BlendModes.ADD);
    this.drawDust();
    this.input.on('pointerdown', this.handlePointerDown, this);
    this.input.on('pointermove', this.handlePointerMove, this);
    this.input.on('pointerup', this.handlePointerUp, this);
    this.input.on('pointerupoutside', this.handlePointerUp, this);
    this.input.on(
      'wheel',
      (_pointer: Phaser.Input.Pointer, _objects: unknown[], _dx: number, dy: number) => {
        if (this.session.rotateSelected(dy > 0 ? Math.PI / 36 : -Math.PI / 36)) {
          this.callbacks.onTransformCommitted(true);
        }
      },
    );
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.unsubscribe());
    this.redraw();
  }

  private drawDust(): void {
    const graphics = this.add.graphics();
    for (let index = 0; index < 80; index += 1) {
      const x = (index * 137.5) % 960;
      const y = (index * 79.3) % 540;
      const alpha = 0.08 + (index % 4) * 0.018;
      graphics.fillStyle(0x8fd9ed, alpha).fillCircle(x, y, index % 7 === 0 ? 1.2 : 0.7);
    }
  }

  private redraw(): void {
    this.boardGraphics.clear();
    this.glowGraphics.clear();
    this.beamGraphics.clear();
    this.coreGraphics.clear();
    this.objectGraphics.clear();
    this.overlayGraphics.clear();
    for (const label of this.labels) label.destroy();
    this.labels.length = 0;
    this.drawBoard();
    this.drawObjects();
    this.drawBeams();
    this.drawSelection();
  }

  private drawBoard(): void {
    this.boardGraphics.fillStyle(0x07101c, 1).fillRect(0, 0, 960, 540);
    this.boardGraphics.lineStyle(1, palette.grid, 0.24);
    for (let x = 0; x <= 960; x += 30) this.boardGraphics.lineBetween(x, 0, x, 540);
    for (let y = 0; y <= 540; y += 30) this.boardGraphics.lineBetween(0, y, 960, y);
    this.boardGraphics.lineStyle(2, palette.grid, 0.7).strokeRect(1, 1, 958, 538);
  }

  private drawBeams(): void {
    for (const segment of this.snapshot.trace.segments) {
      const color = BAND_COLORS[segment.band];
      const alpha = Math.max(0.12, Math.min(1, segment.intensity));
      this.glowGraphics
        .lineStyle(18, color, 0.1 * alpha)
        .lineBetween(segment.start.x, segment.start.y, segment.end.x, segment.end.y);
      this.beamGraphics
        .lineStyle(6, color, 0.66 * alpha)
        .lineBetween(segment.start.x, segment.start.y, segment.end.x, segment.end.y);
      this.coreGraphics
        .lineStyle(1.6, 0xf5fdff, 0.9 * alpha)
        .lineBetween(segment.start.x, segment.start.y, segment.end.x, segment.end.y);
      if (segment.termination === 'absorbed') {
        this.coreGraphics.fillStyle(color, 0.8).fillCircle(segment.end.x, segment.end.y, 3.5);
      }
    }
  }

  private drawObjects(): void {
    const scene = sceneForLevel(this.snapshot.level, this.snapshot.states);
    for (const object of scene.objects) this.drawObject(object);
    for (const emitter of scene.emitters) {
      const directionX = Math.cos(emitter.rotation);
      const directionY = Math.sin(emitter.rotation);
      this.objectGraphics.fillStyle(0x18283a, 1).fillCircle(emitter.x, emitter.y, 22);
      this.objectGraphics
        .lineStyle(2, palette.metalEdge, 0.9)
        .strokeCircle(emitter.x, emitter.y, 22);
      this.objectGraphics
        .fillStyle(BAND_COLORS[emitter.spectrum[0] ?? 'blue'], 1)
        .fillCircle(emitter.x, emitter.y, 7);
      this.objectGraphics
        .lineStyle(3, 0xaedce8, 0.9)
        .lineBetween(
          emitter.x,
          emitter.y,
          emitter.x + directionX * 30,
          emitter.y + directionY * 30,
        );
      if (this.debugMode) this.addDebugLabel(emitter.id, emitter.x, emitter.y - 34);
    }
  }

  private drawObject(object: OpticalObject): void {
    if (object.type === 'mirror') this.drawMirror(object);
    else if (object.type === 'prism') this.drawPrism(object);
    else if (object.type === 'lens') this.drawLens(object);
    else if (object.type === 'receiver') this.drawReceiver(object);
    else {
      const vertices = rectVertices(object).map(
        (point) => new Phaser.Math.Vector2(point.x, point.y),
      );
      this.objectGraphics
        .fillStyle(object.type === 'absorber' ? 0x28191e : palette.wall, 0.98)
        .fillPoints(vertices, true);
      this.objectGraphics
        .lineStyle(2, object.type === 'absorber' ? 0x6e3b48 : palette.wallEdge, 1)
        .strokePoints(vertices, true, true);
    }
    if (this.debugMode) this.addDebugLabel(object.id, object.x, object.y - 34);
  }

  private drawMirror(mirror: Mirror): void {
    const [a, b] = mirrorEndpoints(mirror);
    this.objectGraphics.lineStyle(14, palette.metal, 1).lineBetween(a.x, a.y, b.x, b.y);
    this.objectGraphics.lineStyle(5, 0xb8f7ff, 0.95).lineBetween(a.x, a.y, b.x, b.y);
    this.objectGraphics.lineStyle(1, 0xffffff, 0.9).lineBetween(a.x, a.y, b.x, b.y);
  }

  private drawPrism(prism: Prism): void {
    const points = prismVertices(prism).map((point) => new Phaser.Math.Vector2(point.x, point.y));
    this.objectGraphics.fillStyle(palette.glass, 0.18).fillPoints(points, true);
    this.objectGraphics.lineStyle(7, 0x6cd6eb, 0.1).strokePoints(points, true, true);
    this.objectGraphics.lineStyle(2, 0xb8f5ff, 0.8).strokePoints(points, true, true);
  }

  private drawLens(lens: Lens): void {
    const [a, b] = lensEndpoints(lens);
    this.objectGraphics
      .lineStyle(18, lens.focalLength > 0 ? 0x4fc5e3 : 0x8f9cff, 0.18)
      .lineBetween(a.x, a.y, b.x, b.y);
    this.objectGraphics.lineStyle(4, 0xa7efff, 0.85).lineBetween(a.x, a.y, b.x, b.y);
    this.objectGraphics.fillStyle(0xe7fcff, 0.9).fillCircle(a.x, a.y, 3).fillCircle(b.x, b.y, 3);
  }

  private drawReceiver(receiver: Receiver): void {
    const reading = this.snapshot.trace.receivers.find((item) => item.receiverId === receiver.id);
    const satisfied = reading?.satisfied ?? false;
    if (satisfied) {
      this.objectGraphics
        .fillStyle(palette.gold, 0.12)
        .fillCircle(receiver.x, receiver.y, receiver.radius + 14);
      this.objectGraphics
        .lineStyle(5, palette.gold, 0.9)
        .strokeCircle(receiver.x, receiver.y, receiver.radius + 5);
    } else {
      this.objectGraphics
        .lineStyle(3, palette.metalEdge, 0.65)
        .strokeCircle(receiver.x, receiver.y, receiver.radius + 5);
    }
    const bands = ['red', 'green', 'blue'] as const;
    for (let index = 0; index < bands.length; index += 1) {
      const band = bands[index]!;
      const required = receiver.requirement[band] ?? 0;
      if (required <= 0) continue;
      const value = reading?.[band] ?? 0;
      const active = value >= required - (receiver.requirement.tolerance ?? 0.04);
      this.objectGraphics.lineStyle(4, BAND_COLORS[band], active ? 1 : 0.22);
      this.objectGraphics.beginPath();
      this.objectGraphics.arc(
        receiver.x,
        receiver.y,
        receiver.radius,
        -Math.PI / 2 + index * 2.08,
        -Math.PI / 2 + index * 2.08 + 1.65,
      );
      this.objectGraphics.strokePath();
    }
    this.objectGraphics
      .fillStyle(satisfied ? 0xffedb0 : 0x07101c, 1)
      .fillCircle(receiver.x, receiver.y, Math.max(4, receiver.radius - 8));
  }

  private drawSelection(): void {
    if (!this.snapshot.selectedId) return;
    const state = this.snapshot.states.find((entry) => entry.id === this.snapshot.selectedId);
    if (!state?.placed) return;
    this.overlayGraphics
      .lineStyle(2, this.validDrag ? palette.cyan : palette.danger, 0.95)
      .strokeCircle(state.x, state.y, 48);
    this.overlayGraphics
      .lineStyle(1, this.validDrag ? palette.cyanDim : palette.danger, 0.7)
      .strokeCircle(state.x, state.y, 62);
    for (let index = 0; index < 24; index += 1) {
      const angle = (index / 24) * Math.PI * 2;
      const inner = index % 3 === 0 ? 53 : 56;
      const outer = 61;
      this.overlayGraphics
        .lineStyle(1, palette.cyan, index % 3 === 0 ? 0.8 : 0.38)
        .lineBetween(
          state.x + Math.cos(angle) * inner,
          state.y + Math.sin(angle) * inner,
          state.x + Math.cos(angle) * outer,
          state.y + Math.sin(angle) * outer,
        );
    }
  }

  private addDebugLabel(value: string, x: number, y: number): void {
    const label = this.add
      .text(x, y, value, { fontFamily: 'monospace', fontSize: '11px', color: palette.text })
      .setOrigin(0.5);
    this.labels.push(label);
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    const selected = this.snapshot.states.find(
      (state) => state.id === this.snapshot.selectedId && state.placed,
    );
    if (selected) {
      const distance = Phaser.Math.Distance.Between(pointer.x, pointer.y, selected.x, selected.y);
      if (distance >= 44 && distance <= 76) {
        this.session.beginChange(selected.id);
        this.drag = {
          id: selected.id,
          mode: 'rotate',
          offsetX: 0,
          offsetY: 0,
          pointerAngle: Phaser.Math.Angle.Between(selected.x, selected.y, pointer.x, pointer.y),
          objectRotation: selected.rotation,
        };
        return;
      }
    }
    const candidate = [...this.snapshot.states]
      .filter((state) => state.placed)
      .map((state) => ({
        state,
        distance: Phaser.Math.Distance.Between(pointer.x, pointer.y, state.x, state.y),
      }))
      .filter((entry) => entry.distance <= 44)
      .sort((a, b) => a.distance - b.distance)[0];
    if (!candidate) {
      this.session.select(null);
      this.callbacks.onSelection(null);
      return;
    }
    this.session.beginChange(candidate.state.id);
    this.callbacks.onSelection(candidate.state.id);
    this.drag = {
      id: candidate.state.id,
      mode: 'move',
      offsetX: pointer.x - candidate.state.x,
      offsetY: pointer.y - candidate.state.y,
      pointerAngle: 0,
      objectRotation: candidate.state.rotation,
    };
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.drag || !pointer.isDown) return;
    if (this.drag.mode === 'move') {
      this.validDrag = this.session.updateElement(this.drag.id, {
        x: pointer.x - this.drag.offsetX,
        y: pointer.y - this.drag.offsetY,
      });
    } else {
      const state = this.snapshot.states.find((entry) => entry.id === this.drag?.id);
      if (!state) return;
      const angle = Phaser.Math.Angle.Between(state.x, state.y, pointer.x, pointer.y);
      const event = pointer.event;
      const snap = event instanceof MouseEvent && event.shiftKey;
      const raw = this.drag.objectRotation + Phaser.Math.Angle.Wrap(angle - this.drag.pointerAngle);
      const rotation = snap ? Math.round(raw / (Math.PI / 12)) * (Math.PI / 12) : raw;
      this.validDrag = this.session.updateElement(this.drag.id, { rotation });
    }
    this.redraw();
  }

  private handlePointerUp(): void {
    if (!this.drag) return;
    const changed = this.session.commitChange();
    this.callbacks.onTransformCommitted(this.validDrag);
    this.validDrag = true;
    this.drag = null;
    if (!changed) this.redraw();
  }
}
