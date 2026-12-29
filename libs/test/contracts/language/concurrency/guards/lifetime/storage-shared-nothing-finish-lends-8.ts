import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
function f(a: Atomic<int32>, s: Arc<P>): void { a.value; s.weak; s.value.n = 1; }
export function main(): void {}