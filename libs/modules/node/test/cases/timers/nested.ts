import { Mutex } from "common:mutex";
import { Rc } from "common:rc";
import { drop } from "lang:classes";

import { EventEmitter, once } from "node:events";
import { setInterval, setTimeout, Timer } from "js:timers";
import { stdout } from "node:process";

class Finisher {
    private readonly emitter: Rc<EventEmitter<string>>;

    constructor(emitter: Rc<EventEmitter<string>>) {
        this.emitter = emitter.clone();
    }

    @drop
    release(this: mut<Finisher>): void {
        try {
            const target = this.emitter.clone();
            setTimeout(move((): void => {
                stdout().write("drop\n");
                target.value.emit("done", "done");
            }), 0);
        } catch {}
    }
}

class IntervalState {
    timer: Timer | null;
    constructor() { this.timer = null; }
}

function interval(done: Rc<EventEmitter<string>>, last: boolean): void {
    const current = new Rc<Mutex<IntervalState>>(new Mutex<IntervalState>(new IntervalState()));
    const self = current.clone();
    const finish = done.clone();
    const timer = setInterval(move((): void => {
        {
            let lock = self.value.lock();
            const interval: borrow<Timer | null> = lock.value.timer;
            if (interval === null) throw new Error("missing interval");
            interval.cancel();
        }
        if (last) {
            stdout().write("second interval\n");
            const dropped = new Finisher(finish);
        } else {
            stdout().write("first interval\n");
            interval(finish, true);
        }
    }), 1);
    let lock = current.value.lock();
    lock.value.timer = move(timer);
}

function rearm(done: Rc<EventEmitter<string>>, remaining: uint32): void {
    const next = done.clone();
    setTimeout(move((): void => {
        stdout().write("rearm\n");
        if (remaining > 0) rearm(next, remaining - 1);
        else interval(next, false);
    }), 1);
}

function nested(done: Rc<EventEmitter<string>>): void {
    const next = done.clone();
    setTimeout(move((): void => {
        const finish = next.clone();
        setTimeout(move((): void => {
            stdout().write("inner timeout\n");
            rearm(finish, 2);
        }), 1);
    }), 1);
}

export async function main(): Task<void> {
    const emitter = new Rc<EventEmitter<string>>(new EventEmitter<string>());
    const done = once(emitter.value, "done");

    nested(emitter);

    if (await move(done) !== "done") throw new Error("completion");
}
