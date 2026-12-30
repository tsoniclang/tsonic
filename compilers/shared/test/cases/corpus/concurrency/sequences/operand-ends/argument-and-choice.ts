import { record, notes } from "./boundary";
class D {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<D>): void { record(this.n); }
}
function read(d: D): int32 { return d.n; }
function total(a: D, b: D): int32 { return a.n + b.n; }
function* rows(two: owned<boolean>): Sequence<int32> {
    const outer = new D(9);
    yield two ? total(new D(1), new D(2)) : read(new D(4));
}
export function run(two: boolean): int32[] {
    for (const item of rows(two)) {
        record(10 + item);
        break;
    }
    return notes();
}
