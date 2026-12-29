import { record, notes, started } from "./boundary";

function* pending(id: owned<int32>): Sequence<int32> {
    try { yield id; }
    finally {
        if (id === 3) throw new Error("old");
        throw new Error("fresh");
    }
}

class Job {
    id: int32;
    fails: boolean;
    constructor(id: int32, fails: boolean) {
        this.id = id;
        this.fails = fails;
    }
    @drop end(this: mut<Job>): void {
        record(this.id);
        if (this.fails) {
            const items = started(pending(this.id));
        }
    }
}

function choose(which: int32, handle: boolean, a: owned<Job>, b: owned<Job>, old: owned<Job>, fresh: owned<Job>): Job {
    let x = move(old);
    try {
        if (which === 1) return move(a);
        if (which === 2) return move(b);
        throw new Error("body");
    } finally {
        if (handle) {
            try { x = move(fresh); }
            catch (e) { if (e.message === "old" && x.id === 4) record(6); }
        } else {
            x = move(fresh);
        }
    }
}

// 1 and 2 are the possible results, 3 the old job, 4 its replacement.
// 5 records correct delivery, 6 the inner catch seeing fresh, 7–9 the escaping error.
export function run(which: int32, fail: int32, handle: boolean): int32[] {
    try {
        const result = choose(which, handle, new Job(1, false), new Job(2, false),
            new Job(3, fail === 3), new Job(4, fail === 4));
        if (result.id === which) record(5);
    } catch (e) {
        if (e.message === "old") record(7);
        if (e.message === "fresh") record(8);
        if (e.message === "body") record(9);
    }
    return notes();
}
