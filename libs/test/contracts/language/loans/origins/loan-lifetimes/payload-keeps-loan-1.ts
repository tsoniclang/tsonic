import { Mutex } from "common:mutex";
class C { n: int32; constructor() { this.n = 0; } }
class V { c: borrow<C, c>; constructor(c: C) { this.c = c; } }
export function f(d: C, m: Mutex<V>): void { let g = m.lock(); g.value = new V(d); }