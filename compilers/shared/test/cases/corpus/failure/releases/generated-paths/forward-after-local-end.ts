// Generated body 870
import { record, notes } from "./boundary";

class Item {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<Item>): void { record(this.n); }
}

function fail(): void {
    const outside = new Item(1);
    try {
        try { throw new Error("first"); }
        catch {
            try { throw new Error("second"); }
            finally { const inner = new Item(6); }
        }
    } finally {}
}
export function run(): int32[] {
    try { fail(); } catch { record(99); }
    return notes();
}
