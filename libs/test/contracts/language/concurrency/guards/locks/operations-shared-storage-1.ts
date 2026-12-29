import { Arc, Weak } from "common:arc";
class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
function f(s: owned<Arc<P>>): void { const j = move((): Weak<P> => s.downgrade()); j(); }
export function main(): void {}