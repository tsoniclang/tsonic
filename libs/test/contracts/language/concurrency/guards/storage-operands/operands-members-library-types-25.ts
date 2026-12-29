import { Arc } from "common:arc";
class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
function f(m: Arc<P>): P { return m.value; }
export function main(): void {}