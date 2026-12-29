import { Mutex } from "common:mutex";
class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
function f(m: Mutex<P>): void { let g = m.lock(); const p = g.value; }
export function main(): void {}