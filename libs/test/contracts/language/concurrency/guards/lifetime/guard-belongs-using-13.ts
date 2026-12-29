import { Arc } from "common:arc";
class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
function eatP(p: owned<P>): void {}
function f(m: Arc<P>): void { eatP(move(m.value)); }
export function main(): void {}