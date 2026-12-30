import { Atomic } from "../atomic";
import { Map } from "../collections";
import { Mutex } from "../mutex";

import { duration } from "./format";

class Labels {
    counts: Map<string, int64>;
    starts: Map<string, int64>;

    constructor() {
        this.counts = new Map<string, int64>();
        this.starts = new Map<string, int64>();
    }
}

export class ConsoleState {
    private readonly groups: Atomic<uint32>;
    private readonly labels: Mutex<Labels>;

    constructor() {
        this.groups = new Atomic<uint32>(0);
        this.labels = new Mutex<Labels>(new Labels());
    }

    // Every line reads the depth, so it needs no lock. Changes hold the lock of the labels.
    depth(): uint32 {
        return this.groups.load();
    }

    enter(): uint32 {
        let guard = this.labels.lock();
        const depth = this.groups.load();
        this.groups.store(depth + 1);
        return depth;
    }

    leave(): void {
        let guard = this.labels.lock();
        const depth = this.groups.load();
        if (depth > 0) {
            this.groups.store(depth - 1);
        }
    }

    count(label: string): string {
        let value: int64 = 0;
        {
            let guard = this.labels.lock();
            value = (guard.value.counts.get(label) ?? int64(0)) + int64(1);
            guard.value.counts.set(label, value);
        }
        return label + ": " + `${value}`;
    }

    reset(label: string): boolean {
        let guard = this.labels.lock();
        if (guard.value.counts.get(label) === null) {
            return false;
        }
        guard.value.counts.set(label, int64(0));
        return true;
    }

    start(label: string, now: int64): boolean {
        let guard = this.labels.lock();
        if (guard.value.starts.get(label) !== null) {
            return false;
        }
        guard.value.starts.set(label, now);
        return true;
    }

    elapsed(label: string, now: int64, finish: boolean, rounded: boolean): string | null {
        let elapsed: int64 = 0;
        {
            let guard = this.labels.lock();
            const start = guard.value.starts.get(label);
            if (start === null) {
                return null;
            }
            elapsed = now - start;
            if (finish) {
                guard.value.starts.remove(label);
            }
        }
        return label + ": " + duration(elapsed, rounded);
    }
}
