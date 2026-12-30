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
    record(10);
    return value;
}
async function sum(): Task<int32> { return await pause(read(new D(4)) + read(new D(5))); }
export async function run(): Task<int32[]> {
    const value = await pause(read(new D(1)) + read(new D(2)));
    record(value + 20);
    record(await sum() + 20);
    return notes();
}
