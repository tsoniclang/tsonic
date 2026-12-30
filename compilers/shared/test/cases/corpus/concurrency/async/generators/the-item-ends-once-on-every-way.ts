import { record, notes } from "./boundary";
class D {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<D>): void { record(this.n); }
}
async function* rows(): AsyncSequence<D> {
    yield new D(1);
    yield new D(2);
}
function keep(d: owned<D>): void { record(30 + d.n); }
async function rounds(way: owned<int32>): Task<void> {
    outer: for (let i: int32 = 0; i < 2; i += 1) {
        for await (const item of rows()) {
            record(10 + item.n);
            if (way === 1) { continue; }
            if (way === 2) { continue outer; }
            if (way === 3) { break; }
            if (way === 4) { return; }
            if (way === 5) { throw new Error("way"); }
            if (way === 6) { keep(move(item)); } else { record(20 + item.n); }
        }
    }
}
export async function run(way: owned<int32>): Task<int32[]> {
    try { await rounds(way); } catch { record(9); }
    return notes();
}
