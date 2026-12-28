import { drop } from "lang:classes";
import { Mutex, Atomic } from "lang:threads";
import { setTimeout, Timeout } from "../timers";

export class Deadline {
    private readonly duration: Atomic<uint32>;
    private readonly timer: Mutex<Timeout | null>;

    constructor() {
        this.duration = new Atomic<uint32>(0);
        this.timer = new Mutex<Timeout | null>(null);
    }

    set(delay: uint32, fire: owned<() => void>): void {
        this.stop();
        if (delay === 0) return;
        const timer = setTimeout(move(fire), delay);
        using guard = this.timer.lock();
        guard.value = move(timer);
        this.duration.store(delay);
    }

    touch(): boolean {
        if (this.duration.load() === 0) return false;
        using guard = this.timer.lock();
        if (guard.value === null || guard.value.isClosed()) return false;
        guard.value.refresh();
        return true;
    }

    renew(delay: uint32): boolean {
        return this.duration.load() === delay && this.touch();
    }

    stop(): void {
        if (this.duration.load() === 0) return;
        this.duration.store(0);
        using guard = this.timer.lock();
        const timer = replace(guard.value, null);
        if (timer !== null) timer.close();
    }

    @drop
    release(this: mut<Deadline>): void {
        try { this.stop(); } catch {}
    }
}
