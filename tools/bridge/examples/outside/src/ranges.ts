import { Interval } from "./interval";

export type Bounds = { start: int32, stop: int32 };

export function include(bounds: Bounds, value: int32): Bounds {
    const interval = new Interval(bounds.start, bounds.stop);
    const result = interval.include(value);
    return { start: result.start, stop: result.stop };
}
