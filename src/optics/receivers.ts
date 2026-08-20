import { clamp } from './geometry';
import type { Receiver, ReceiverReading, SpectralBand } from './types';

export type ReceiverAccumulator = Map<string, Record<SpectralBand, number>>;

export function addReceiverContribution(
  accumulator: ReceiverAccumulator,
  receiverId: string,
  band: SpectralBand,
  intensity: number,
): void {
  const reading = accumulator.get(receiverId) ?? { red: 0, green: 0, blue: 0 };
  reading[band] = clamp(reading[band] + intensity, 0, 1);
  accumulator.set(receiverId, reading);
}

export function evaluateReceiver(
  receiver: Receiver,
  accumulator: ReceiverAccumulator,
): ReceiverReading {
  const values = accumulator.get(receiver.id) ?? { red: 0, green: 0, blue: 0 };
  const total = values.red + values.green + values.blue;
  const tolerance = receiver.requirement.tolerance ?? 0.04;
  const requiredBands = (['red', 'green', 'blue'] as const).filter(
    (band) => receiver.requirement[band] !== undefined,
  );
  const channelsSatisfied = requiredBands.every((band) => {
    const target = receiver.requirement[band] ?? 0;
    return values[band] + tolerance >= target;
  });
  return {
    receiverId: receiver.id,
    ...values,
    total,
    satisfied: total + tolerance >= receiver.requirement.minTotal && channelsSatisfied,
  };
}
