import { TimerHandle } from "common:timers";
import { Timer } from "./timers/handles";
export { Timer } from "./timers/handles";
export { microtask as queueMicrotask } from "common:tasks";

export function setTimeout(callback: owned<() => void>, milliseconds: uint32): Timer {
    return new Timer(new TimerHandle(move(callback), milliseconds, false));
}

export function clearTimeout(timer: Timer | null): void {
    if (timer !== null) timer.cancel();
}

export function setInterval(callback: owned<() => void>, milliseconds: uint32): Timer {
    return new Timer(new TimerHandle(move(callback), milliseconds, true));
}

export function clearInterval(timer: Timer | null): void {
    if (timer !== null) timer.cancel();
}

export function setImmediate(callback: owned<() => void>): Timer {
    return new Timer(new TimerHandle(move(callback), 0, false));
}

export function clearImmediate(timer: Timer | null): void {
    if (timer !== null) timer.cancel();
}
