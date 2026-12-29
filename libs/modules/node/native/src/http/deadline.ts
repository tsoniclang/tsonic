import { Atomic } from "common:atomic";
import { Mutex } from "common:mutex";
import { replace } from "common:ownership";
import { drop } from "lang:classes";

import { setTimeout, Timer } from "js:timers";

export class Deadline {
    private readonly duration: Atomic<uint32>;
    private readonly timer: Mutex<Timer | null>;

    constructor() {
        this.duration = new Atomic<uint32>(0);
        this.timer = new Mutex<Timer | null>(null);
    }

    set(delay: uint32, fire: owned<() => void>): void {
        this.stop();
        if (delay === 0) {
            return;
        }
        const timer = setTimeout(move(fire), delay);
        let guard = this.timer.lock();
        guard.value = move(timer);
        this.duration.store(delay);
    }

    touch(): boolean {
        if (this.duration.load() === 0) {
            return false;
        }
        let guard = this.timer.lock();
        const timer: borrow<Timer | null> = guard.value;
        if (timer === null || timer.isClosed()) {
            return false;
        }
        timer.refresh();
        return true;
    }

    renew(delay: uint32): boolean {
        return this.duration.load() === delay && this.touch();
    }

    stop(): void {
        if (this.duration.load() === 0) {
            return;
        }
        this.duration.store(0);
        let guard = this.timer.lock();
        const timer = replace(guard.value, null);
        if (timer !== null) {
            timer.cancel();
        }
    }

    @drop
    release(this: mut<Deadline>): void {
        try {
            this.stop();
        } catch {}
    }
}
