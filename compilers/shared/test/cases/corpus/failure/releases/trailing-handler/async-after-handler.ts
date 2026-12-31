import { record, notes, started } from "./boundary";

function* pending(n: owned<int32>): Sequence<int32> {
    try { yield n; }
    finally { record(n); throw new Error("close"); }
}

class Bad {
    constructor() {}
    @drop end(this: mut<Bad>): void { const first = started(pending(1)); }
}

async function leave(): Task<void> {
    try { const item = new Bad(); }
    finally {
        try { const inner = started(pending(2)); } catch { record(3); }
        record(4);
    }
    record(98);
}

export async function run(): Task<int32[]> {
    try { await leave(); record(77); }
    catch { record(99); }
    return notes();
}
