import { later } from "./turn";
async function pau(): Task<int32> { await later(); return 1; }
class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
function two(a: mut<int32>, b: int32): int32 { a += b; return a; }
async function f(p: owned<P>): Task<int32> { return two(p.n, await pau()); }
export async function run(): Task<int32> { return await f(new P(4)); }