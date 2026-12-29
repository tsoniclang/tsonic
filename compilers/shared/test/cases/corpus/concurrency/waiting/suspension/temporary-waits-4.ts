import { later } from "./turn";
class C { n: int32; constructor() { this.n = 6; } }
class V { c: borrow<C, c>; constructor(c: C) { this.c = c; } }
async function w(): Task<int32> { await later(); return 1; }
function two(a: V, b: int32): int32 { return a.c.n + b; }
async function f(d: owned<C>): Task<int32> { return two(new V(d), await w()); }
export async function run(): Task<int32> { return await f(new C()); }