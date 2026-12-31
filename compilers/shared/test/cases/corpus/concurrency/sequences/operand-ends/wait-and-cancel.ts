import { later } from "./turn";
import { record, notes } from "./boundary";
class D {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<D>): void { record(this.n); }
}
function read(d: D): int32 { return d.n; }
async function pause(value: owned<int32>): Task<int32> {
    await later();
    return value;
}
async function readBoth(): Task<int32> {
    const value = await pause(read(new D(1)) + read(new D(2)));
    return value;
}
export async function run(cancel: owned<boolean>): Task<int32[]> {
    if (cancel) {
        const pending = readBoth();
        record(8);
    } else {
        const value = await readBoth();
        record(value + 10);
    }
    return notes();
}
