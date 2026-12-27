import { later } from "./turn";
class C { n: int32; constructor() { this.n = 6; } }
async function w(): Task<int32> { await later(); return 1; }
function two(a: C, b: int32): int32 { return a.n + b; }
async function f(b: boolean): Task<int32> { return two(b ? new C() : new C(), await w()); }
export async function run(): Task<int32> { const a = await f(true); const b = await f(false); return a + b; }