import { later } from "./turn";
async function pause(): Task<void> { await later(); }
class A { n: int32; constructor(n: int32) { this.n = n; } }
async function total(l: owned<A[]>): Task<int32> { const first: borrow<A> = l[0]; for (const a of l) await pause(); return first.n; }
export async function run(): Task<int32> { return await total([new A(4), new A(9)]); }