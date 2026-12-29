import { timeoutWait } from "common:timers";
import { Ticks } from "common:timers/handles";
import { Wake } from "common:tasks/completion";
import { Timer, setInterval } from "js:timers";
export { timeoutWait } from "common:timers";

export function immediateWait(referenced: boolean): Task<void> {
    return timeoutWait(0, referenced);
}

export class IntervalHandle {
    readonly ticks: Ticks;
    readonly ready: Wake;
    readonly timer: Timer;

    constructor(delay: uint32, referenced: boolean) {
        const ticks = new Ticks();
        const ready = new Wake();
        this.ticks = ticks.clone();
        this.ready = ready.clone();
        this.timer = setInterval(
            move((): void => {
                if (ticks.push()) {
                    ready.wake();
                }
            }),
            delay,
        );
        if (!referenced) {
            this.timer.unref();
        }
    }
}

export function startInterval(delay: uint32, referenced: boolean): IntervalHandle {
    return new IntervalHandle(delay, referenced);
}

export async function intervalWait(handle: IntervalHandle): Task<void> {
    const ticks = handle.ticks.clone();
    const ready = handle.ready.clone();
    while (!ticks.take()) {
        await ready.wait();
    }
}

export function clearInterval(handle: IntervalHandle): void {
    if (handle.ticks.close()) {
        handle.timer.cancel();
        handle.ready.wake();
    }
}
