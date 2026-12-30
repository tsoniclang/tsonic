// Generated body 941
import { record, notes, started } from "./boundary";

function* pending(n: owned<int32>): Sequence<int32> {
    try { yield n; }
    finally { record(n); throw new Error("close"); }
}

class Item {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<Item>): void { record(this.n); }
}

function answer(): Item {
    try {
        try { throw new Error("first"); }
        finally { const inner = new Item(6); }
    } finally {
        const last = started(pending(7));
        return new Item(8);
    }
}
export function run(): int32[] {
    try { const value = answer(); record(77); }
    catch { record(99); }
    return notes();
}
