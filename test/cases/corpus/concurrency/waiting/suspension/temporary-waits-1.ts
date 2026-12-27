import { later } from "./turn";
class C { n: int32; constructor() { this.n = 0; } }
async function w(): Task<int32> { await later(); return 1; }
function two(a: C, b: int32): int32 { return b; }
export async function f(): Task<int32> { return two(new C(), await w()); }