import {
    IntervalHandle,
    startInterval as jsStartInterval,
    timeoutWait as jsTimeoutWait
} from "./wait-host.js";
export { clearInterval, immediateWait, intervalWait } from "./wait-host.js";
export function timeoutWait(delay: uint32, ref: boolean): Task<void> {
    return jsTimeoutWait(float64(delay), ref);
}

export function startInterval(delay: uint32, ref: boolean): IntervalHandle {
    return jsStartInterval(float64(delay), ref);
}
