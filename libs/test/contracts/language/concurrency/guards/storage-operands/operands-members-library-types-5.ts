import { Arc } from "common:arc";
class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
function f(a: Arc<P>): void { (a).value = new P(1); }
export function main(): void {}