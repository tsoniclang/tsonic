import { later } from "./turn";
async function pause(): Task<void> { await later(); }
class A { n: int32; constructor(n: int32) { this.n = n; } }
async function total(l: owned<A[]>): Task<int32> { let n: int32 = 0; for (const a of l) { const f = (): int32 => a.n; await pause(); n += f(); } return n; }
export async function run(): Task<int32> { return await total([new A(2), new A(3)]); }