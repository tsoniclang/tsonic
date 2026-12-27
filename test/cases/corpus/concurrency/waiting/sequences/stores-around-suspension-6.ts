import { later } from "./turn";
async function pau(): Task<int32> { await later(); return 1; }
class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
async function f(): Task<int32> { const p = new P(1); const q: borrow<P> = p; await pau(); return q.n; }
export async function run(): Task<int32> { return await f(); }