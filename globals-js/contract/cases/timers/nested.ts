import { Mutex } from "common:mutex";
import { Rc } from "common:rc";
import { drop } from "lang:classes";

import { setTimeout, setInterval, queueMicrotask, Timer } from "js:timers";
import { ReadableStream, ReadableStreamSource, ReadableStreamDefaultController } from "js:streams";
import { console } from "js:console";

class Dropper {
    readonly done: ReadableStreamDefaultController;

    constructor(done: ReadableStreamDefaultController) {
        this.done = done.clone();
    }

    @drop
    release(this: mut<Dropper>): void {
        try {
            const finish = this.done.clone();
            setTimeout(move((): void => {
                console.log("drop");
                finish.close();
            }), 0);
        } catch {}
    }
}

function microtasks(done: ReadableStreamDefaultController): void {
    const finish = done.clone();
    queueMicrotask(move((): void => {
        const next = finish.clone();
        queueMicrotask(move((): void => {
            console.log("microtasks");
            {
                const dropped = new Dropper(next);
            }
        }));
    }));
}

class IntervalState {
    timer: Timer | null;
    constructor() { this.timer = null; }
}

function interval(done: ReadableStreamDefaultController, last: boolean): void {
    const current = new Rc<Mutex<IntervalState>>(new Mutex<IntervalState>(new IntervalState()));
    const self = current.clone();
    const finish = done.clone();
    const timer = setInterval(move((): void => {
        {
            let lock = self.value.lock();
            const active = lock.value.timer.clone();
            if (active === null) throw new Error("missing interval");
            active.cancel();
        }
        if (last) {
            console.log("second interval");
            microtasks(finish);
        } else {
            console.log("first interval");
            interval(finish, true);
        }
    }), 1);
    let lock = current.value.lock();
    lock.value.timer = move(timer);
}

function rearm(done: ReadableStreamDefaultController, remaining: uint32): void {
    const next = done.clone();
    setTimeout(move((): void => {
        console.log("rearm");
        if (remaining > 0) rearm(next, remaining - 1);
        else interval(next, false);
    }), 1);
}

function nested(done: ReadableStreamDefaultController): void {
    const next = done.clone();
    const current = new Rc<Mutex<IntervalState>>(new Mutex<IntervalState>(new IntervalState()));
    const self = current.clone();
    const timer = setTimeout(move((): void => {
        const finish = next.clone();
        const prior = self.clone();
        setTimeout(move((): void => {
            {
                let lock = prior.value.lock();
                const fired = lock.value.timer.clone();
                if (fired === null) throw new Error("missing timeout");
                fired.refresh();
                if (fired.hasRef() || fired.cancelled() || !fired.isClosed()) throw new Error("refreshed completed timeout");
            }
            console.log("inner timeout");
            rearm(finish, 2);
        }), 1);
    }), 1);
    let lock = current.value.lock();
    lock.value.timer = move(timer);
}

export async function main(): Task<void> {
    let source = new ReadableStreamSource();
    source.start = move(async (controller: ReadableStreamDefaultController): Task<void> => {
        nested(controller);
    });
    const stream = new ReadableStream(move(source));
    const reader = stream.getReader();
    const result = await reader.read();
    if (!result.done) throw new Error("unexpected data");
    reader.releaseLock();
}
