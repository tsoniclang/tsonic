import { timeoutWait } from "common:timers";
import { Ticks } from "common:timers/handles";
import { Wake } from "common:tasks/completion";
import { Timeout, setInterval } from "../timers";
export { timeoutWait } from "common:timers";

export function immediateWait(referenced: boolean): Task<void> {
    return timeoutWait(0, referenced);
}

export class IntervalHandle {
    readonly ticks: Ticks;
    readonly ready: Wake;
    readonly timer: Timeout;

    constructor(delay: uint32, referenced: boolean) {
        const ticks = new Ticks();
        const ready = new Wake();
        this.ticks = copy(ticks);
        this.ready = copy(ready);
        this.timer = setInterval(move((): void => {
            if (ticks.push()) ready.wake();
        }), delay);
        if (!referenced) this.timer.unref();
    }
}

export function startInterval(delay: uint32, referenced: boolean): IntervalHandle {
    return new IntervalHandle(delay, referenced);
}

export async function intervalWait(handle: IntervalHandle): Task<void> {
    const ticks = copy(handle.ticks);
    const ready = copy(handle.ready);
    while (!ticks.take()) await ready.wait();
}

export function clearInterval(handle: IntervalHandle): void {
    if (handle.ticks.close()) {
        handle.timer.close();
        handle.ready.wake();
    }
}
