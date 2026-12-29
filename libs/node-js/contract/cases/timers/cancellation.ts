import { Atomic } from "common:atomic";
import { Rc } from "common:rc";
import { setImmediate as scheduleImmediate } from "js:timers";
import {
    setImmediate as delayImmediate,
    setInterval as intervalTicks,
    setTimeout as delay,
    TimerOptions
} from "node:timers/promises";
import { stdout } from "node:process";

function assert(condition: boolean): void {
    if (!condition) {
        throw new Error("assertion failed");
    }
}

async function exerciseImmediate(): Task<void> {
    let liveCount: Rc<Atomic<uint32>> = new Rc<Atomic<uint32>>(new Atomic<uint32>(0));
    let cancelledCount: Rc<Atomic<uint32>> = new Rc<Atomic<uint32>>(new Atomic<uint32>(0));
    let closedCount: Rc<Atomic<uint32>> = new Rc<Atomic<uint32>>(new Atomic<uint32>(0));

    const liveMark = liveCount.clone();
    const live = scheduleImmediate(move((): void => {
        liveMark.value.store(liveMark.value.load() + 1);
    }));
    assert(live.hasRef() === true);
    assert(live.isClosed() === false);
    live.unref();
    assert(live.hasRef() === false);
    live.ref();
    assert(live.hasRef() === true);

    const cancelledMark = cancelledCount.clone();
    const cancelled = scheduleImmediate(move((): void => {
        cancelledMark.value.store(cancelledMark.value.load() + 1);
    }));
    assert(cancelled.hasRef() === true);
    assert(cancelled.isClosed() === false);
    cancelled.cancel();
    assert(cancelled.isClosed() === true);
    assert(cancelled.hasRef() === false);

    const closedMark = closedCount.clone();
    const closed = scheduleImmediate(move((): void => {
        closedMark.value.store(closedMark.value.load() + 1);
    }));
    assert(closed.hasRef() === true);
    assert(closed.isClosed() === false);
    closed.cancel();
    assert(closed.isClosed() === true);
    assert(closed.hasRef() === false);

    let options = new TimerOptions();
    assert(options.ref === null);
    options.ref = true;
    assert((options.ref ?? false) === true);
    await delayImmediate(options);

    assert(liveCount.value.load() === 1);
    assert(cancelledCount.value.load() === 0);
    assert(closedCount.value.load() === 0);
}

async function exercisePromiseTimers(): Task<void> {
    let immediateOptions = new TimerOptions();
    assert(immediateOptions.ref === null);
    immediateOptions.ref = false;
    assert((immediateOptions.ref ?? true) === false);
    immediateOptions.ref = true;
    assert((immediateOptions.ref ?? false) === true);
    await delayImmediate(immediateOptions);

    let timeoutOptions = new TimerOptions();
    timeoutOptions.ref = false;
    assert((timeoutOptions.ref ?? true) === false);
    timeoutOptions.ref = true;
    await delay(5, timeoutOptions);
}

async function exerciseIntervals(): Task<void> {
    let count: uint32 = 0;
    for await (const tick of intervalTicks(5)) {
        assert(tick < 2);
        count += 1;
        if (count === 2) {
            break;
        }
    }
    assert(count === 2);
    await delay(1);
}

export async function main(): Task<void> {
    await exerciseImmediate();
    await exercisePromiseTimers();
    await exerciseIntervals();
    stdout().write("timers cancellation ok\n");
}
