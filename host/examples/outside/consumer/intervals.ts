import { Interval } from "./interval";
import { include as includeValue } from "./ranges";

export { Interval } from "./interval";

export function include(interval: Interval, value: int32): Interval {
    const result = includeValue({ start: interval.start, stop: interval.stop }, value);
    return new Interval(result.start, result.stop);
}
