export type SpectralBand = 'red' | 'green' | 'blue';

export interface Vec2 {
  readonly x: number;
  readonly y: number;
}

export interface Ray {
  readonly id: string;
  readonly parentId?: string | undefined;
  readonly origin: Vec2;
  readonly direction: Vec2;
  readonly band: SpectralBand;
  readonly intensity: number;
  readonly mediumIndex: number;
  readonly mediumObjectId?: string | undefined;
  readonly depth: number;
}

export type HitType = 'boundary' | 'wall' | 'absorber' | 'mirror' | 'prism' | 'lens' | 'receiver';

export type TerminationReason =
  | 'continued'
  | 'out-of-bounds'
  | 'absorbed'
  | 'received'
  | 'intensity-cutoff'
  | 'depth-limit'
  | 'loop-detected'
  | 'invalid-direction';

export interface RaySegment {
  readonly rayId: string;
  readonly start: Vec2;
  readonly end: Vec2;
  readonly hitType: HitType;
  readonly hitObjectId: string;
  readonly band: SpectralBand;
  readonly intensity: number;
  readonly termination: TerminationReason;
}

interface BaseObject {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly rotation?: number;
  readonly movable?: boolean;
}

export interface Emitter extends BaseObject {
  readonly type: 'emitter';
  readonly rotation: number;
  readonly spectrum: readonly SpectralBand[];
  readonly intensity: number;
  readonly rayCount?: number;
  readonly raySpacing?: number;
}

export interface Mirror extends BaseObject {
  readonly type: 'mirror';
  readonly rotation: number;
  readonly length: number;
  readonly reflectivity?: number;
}

export interface Prism extends BaseObject {
  readonly type: 'prism';
  readonly rotation: number;
  readonly size: number;
}

export interface Lens extends BaseObject {
  readonly type: 'lens';
  readonly rotation: number;
  readonly length: number;
  readonly focalLength: number;
  readonly transmission?: number;
}

export interface ReceiverRequirement {
  readonly red?: number;
  readonly green?: number;
  readonly blue?: number;
  readonly minTotal: number;
  readonly tolerance?: number;
}

export interface Receiver extends BaseObject {
  readonly type: 'receiver';
  readonly radius: number;
  readonly requirement: ReceiverRequirement;
}

export interface RectObject extends BaseObject {
  readonly type: 'wall' | 'absorber';
  readonly width: number;
  readonly height: number;
}

export type OpticalObject = Mirror | Prism | Lens | Receiver | RectObject;
export type PlaceableObject = Mirror | Prism | Lens;

export interface BoardDefinition {
  readonly width: number;
  readonly height: number;
}

export interface OpticalScene {
  readonly board: BoardDefinition;
  readonly emitters: readonly Emitter[];
  readonly objects: readonly OpticalObject[];
}

export interface ReceiverReading {
  readonly receiverId: string;
  readonly red: number;
  readonly green: number;
  readonly blue: number;
  readonly total: number;
  readonly satisfied: boolean;
}

export interface TraceResult {
  readonly segments: readonly RaySegment[];
  readonly receivers: readonly ReceiverReading[];
  readonly tracedRayCount: number;
  readonly safelyTerminated: boolean;
}

export interface Intersection {
  readonly point: Vec2;
  readonly distance: number;
  readonly normal: Vec2;
  readonly hitType: HitType;
  readonly objectId: string;
  readonly object: OpticalObject | null;
}
