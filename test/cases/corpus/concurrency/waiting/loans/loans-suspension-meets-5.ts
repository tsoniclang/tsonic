import { later } from "./turn";
async function pau(): Task<int32> { await later(); return 1; }
class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
function see(n: int32): int32 { return n; }
async function f(): Task<int32> { const p = new P(1); const g = new G2(p.n); await pau(); return 1; }
class G2 { v: borrow<int32, v>; constructor(v: int32) { this.v = v; } @drop end(this: mut<G2>): void { see(this.v); } }
export async function run(): Task<int32> { return await f(); }