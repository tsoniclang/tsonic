import { later } from "./turn";
import { record, notes } from "./boundary";
class D {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<D>): void { record(this.n); }
}
function read(d: D): int32 { return d.n; }
async function pending(): Task<void> {
    try { await later(); }
    finally { record(2); throw new Error("release"); }
}
class Closing {
    @drop end(this: mut<Closing>): void {
        record(1);
        const closing = pending();
    }
}
function make(c: Closing): int32 { return 3; }
function* rows(): Sequence<int32> {
    yield make(new Closing());
}
export function run(): int32[] {
    try {
        for (const item of rows()) record(9);
    } catch {
        record(8);
    }
    return notes();
}
