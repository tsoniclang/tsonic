import { Arc } from "common:arc";
class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
function f(s: Arc<P>): void { const j = move((): Arc<P> => s.clone()); }
export function main(): void {}