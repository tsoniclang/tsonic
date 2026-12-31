import { record, notes } from "./boundary";
class D {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<D>): void { record(this.n); }
}
function read(d: D): int32 { return d.n; }
function* rows(): Sequence<int32[]> {
    yield [read(new D(1)), read(new D(2))];
}
export function run(): int32[] {
    for (const item of rows()) {
        record(10 + item[0] + item[1]);
        break;
    }
    return notes();
}
