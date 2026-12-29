import { Mutex } from "common:mutex";
class Q { v: int32 | null; constructor() { this.v = null; } }
function f(m: Mutex<Q>): int32 { let g = m.lock(); g.value.v = 3; const n: int32 = g.value.v; return n; }
export function main(): void {}