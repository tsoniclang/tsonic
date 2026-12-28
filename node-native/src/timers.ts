import { TimerHandle } from "common:timers";
import { Timeout, Immediate } from "./timers/tokens";
export { Timeout, Immediate } from "./timers/tokens";

export function clearImmediate(immediate: Immediate): void {
    immediate.close();
}

export function clearInterval(timeout: Timeout): void {
    timeout.close();
}

export function clearTimeout(timeout: Timeout): void {
    timeout.close();
}

export function setImmediate(callback: owned<() => void>): Immediate {
    const handle = new TimerHandle(move(callback), 0, false);
    return new Immediate(move(handle));
}

export function setInterval(callback: owned<() => void>, milliseconds: uint32): Timeout {
    const handle = new TimerHandle(move(callback), milliseconds, true);
    return new Timeout(move(handle));
}

export function setTimeout(callback: owned<() => void>, milliseconds: uint32): Timeout {
    const handle = new TimerHandle(move(callback), milliseconds, false);
    return new Timeout(move(handle));
}
