import { record, notes } from "./boundary";
class D {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<D>): void { record(this.n); }
}
function read(d: D): int32 { return d.n; }
function join(d: D, n: int32): int32 {
    if (n === 0) throw new Error("failed");
    return d.n + n;
}
function* rows(): Sequence<int32> {
    yield join(new D(1), read(new D(0)));
}
export function run(): int32[] {
    try {
        for (const item of rows()) record(9);
    } catch {
        record(8);
    }
    return notes();
}
