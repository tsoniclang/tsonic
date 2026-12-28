import { AsyncSequence } from "lang:sequences";
import { timeoutWait, immediateWait, startInterval, intervalWait, clearInterval } from "./wait";

export class TimerOptions {
    ref: boolean | null;

    constructor() {
        this.ref = null;
    }
}

async function* intervalTicks(milliseconds: owned<uint32>, ref: owned<boolean>): AsyncSequence<uint32> {
    const handle = startInterval(milliseconds, ref);
    try {
        let tick: uint32 = 0;
        while (true) {
            await intervalWait(handle);
            yield tick;
            tick += 1;
        }
    } finally {
        clearInterval(handle);
    }
}

export function setImmediate(options: TimerOptions): Task<void> {
    const ref = options.ref ?? true;
    return immediateWait(ref);
}

export function setImmediate(): Task<void> {
    return immediateWait(true);
}

export function setInterval(milliseconds: uint32, options: TimerOptions): AsyncSequence<uint32> {
    const ref = options.ref ?? true;
    return intervalTicks(milliseconds, ref);
}

export function setInterval(milliseconds: uint32): AsyncSequence<uint32> {
    return intervalTicks(milliseconds, true);
}

export function setTimeout(milliseconds: uint32, options: TimerOptions): Task<void> {
    const ref = options.ref ?? true;
    return timeoutWait(milliseconds, ref);
}

export function setTimeout(milliseconds: uint32): Task<void> {
    return timeoutWait(milliseconds, true);
}

export function schedulerWait(milliseconds: uint32): Task<void> {
    return timeoutWait(milliseconds, true);
}
