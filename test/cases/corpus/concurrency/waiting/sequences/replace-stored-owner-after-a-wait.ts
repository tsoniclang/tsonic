import { later } from "./turn";
class Pair {
    n: int32;
    m: int32;
    constructor(n: int32) { this.n = n; this.m = n + 1; }
    @drop end(this: mut<Pair>): void {}
}
export async function run(): Task<int32> {
    let p = new Pair(1);
    for (let i: int32 = 0; i < 3; i += 1) { await later(); p = new Pair(p.m); }
    return 10 * p.n + p.m;
}