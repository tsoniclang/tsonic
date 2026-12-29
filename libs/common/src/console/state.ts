import { Map } from "../collections";
import { Mutex } from "../mutex";
import { Rc } from "../rc";
import { Clone } from "lang:capabilities";

import { duration } from "./format";

class Labels {
    depth: uint32;
    counts: Map<string, int64>;
    starts: Map<string, int64>;

    constructor() {
        this.depth = 0;
        this.counts = new Map<string, int64>();
        this.starts = new Map<string, int64>();
    }
}

export class ConsoleState implements Clone {
    private readonly labels: Rc<Mutex<Labels>>;

    constructor() {
        this.labels = new Rc<Mutex<Labels>>(new Mutex<Labels>(new Labels()));
    }

    depth(): uint32 {
        let guard = this.labels.value.lock();
        return guard.value.depth;
    }

    enter(): uint32 {
        let guard = this.labels.value.lock();
        const depth = guard.value.depth;
        guard.value.depth += 1;
        return depth;
    }

    leave(): void {
        let guard = this.labels.value.lock();
        if (guard.value.depth > 0) {
            guard.value.depth -= 1;
        }
    }

    count(label: string): string {
        let value: int64 = 0;
        {
            let guard = this.labels.value.lock();
            value = (guard.value.counts.get(label) ?? int64(0)) + int64(1);
            guard.value.counts.set(label, value);
        }
        return label + ": " + `${value}`;
    }

    reset(label: string): boolean {
        let guard = this.labels.value.lock();
        if (guard.value.counts.get(label) === null) {
            return false;
        }
        guard.value.counts.set(label, int64(0));
        return true;
    }

    start(label: string, now: int64): boolean {
        let guard = this.labels.value.lock();
        if (guard.value.starts.get(label) !== null) {
            return false;
        }
        guard.value.starts.set(label, now);
        return true;
    }

    elapsed(label: string, now: int64, finish: boolean, rounded: boolean): string | null {
        let elapsed: int64 = 0;
        {
            let guard = this.labels.value.lock();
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
