import { drop } from "lang:classes";
import { Mutex } from "lang:threads";
import { EventEmitter, once } from "node:events";
import { setInterval, setTimeout, Timeout } from "node:timers";
import { stdout } from "node:process";

class Finisher {
    private readonly emitter: Shared<EventEmitter<string>>;

    constructor(emitter: Shared<EventEmitter<string>>) {
        this.emitter = copy(emitter);
    }

    @drop
    release(this: mut<Finisher>): void {
        try {
            const target = copy(this.emitter);
            setTimeout(move((): void => {
                stdout().write("drop\n");
                target.value.emit("done", "done");
            }), 0);
        } catch {}
    }
}

class IntervalState {
    timer: Timeout | null;
    constructor() { this.timer = null; }
}

function interval(done: Shared<EventEmitter<string>>, last: boolean): void {
    const current = new Shared<Mutex<IntervalState>>(new Mutex<IntervalState>(new IntervalState()));
    const self = copy(current);
    const finish = copy(done);
    const timer = setInterval(move((): void => {
        {
            using lock = self.value.lock();
            if (lock.value.timer === null) throw new Error("missing interval");
            lock.value.timer.close();
        }
        if (last) {
            stdout().write("second interval\n");
            const dropped = new Finisher(finish);
        } else {
            stdout().write("first interval\n");
            interval(finish, true);
        }
    }), 1);
    using lock = current.value.lock();
    lock.value.timer = move(timer);
}

function rearm(done: Shared<EventEmitter<string>>, remaining: uint32): void {
    const next = copy(done);
    setTimeout(move((): void => {
        stdout().write("rearm\n");
        if (remaining > 0) rearm(next, remaining - 1);
        else interval(next, false);
    }), 1);
}

function nested(done: Shared<EventEmitter<string>>): void {
    const next = copy(done);
    setTimeout(move((): void => {
        const finish = copy(next);
        setTimeout(move((): void => {
            stdout().write("inner timeout\n");
            rearm(finish, 2);
        }), 1);
    }), 1);
}

export async function main(): Task<void> {
    const emitter = new Shared<EventEmitter<string>>(new EventEmitter<string>());
    const done = once(emitter.value, "done");

    nested(emitter);

    if (await move(done) !== "done") throw new Error("completion");
}
