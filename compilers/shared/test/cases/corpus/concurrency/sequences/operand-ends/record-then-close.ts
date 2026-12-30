import { record, notes } from "./boundary";
class D {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<D>): void { record(this.n); }
}
function read(d: D): int32 { return d.n; }
function* rows(): Sequence<{ a: int32; b: int32 }> {
    yield { a: 1, b: read(new D(2)) };
    record(7);
}
export function run(stop: boolean): int32[] {
    for (const item of rows()) {
        record(10 + item.b);
        if (stop) break;
    }
    return notes();
}
