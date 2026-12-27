import { later } from "./turn";
async function pau(): Task<int32> { await later(); return 1; }
class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
async function f(): Task<int32> { const p = new P(4); return pn(p, await pau()); }
function pn(p: P, n: int32): int32 { return p.n + n; }
export async function run(): Task<int32> { return await f(); }