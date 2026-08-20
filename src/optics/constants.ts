import type { SpectralBand } from './types';

export const OPTICS = {
  epsilon: 0.002,
  parallelEpsilon: 1e-8,
  maxDepth: 48,
  intensityCutoff: 0.008,
  defaultMirrorReflectivity: 0.98,
  prismSurfaceTransmission: 0.97,
  defaultLensTransmission: 0.96,
  airIndex: 1,
  prismIndices: {
    red: 1.49,
    green: 1.52,
    blue: 1.56,
  } satisfies Record<SpectralBand, number>,
  receiverHitBias: 0.0001,
  quantizePosition: 0.5,
  quantizeDirection: 0.005,
} as const;

export const BAND_COLORS: Record<SpectralBand, number> = {
  red: 0xff426d,
  green: 0x56f39a,
  blue: 0x45a7ff,
};
