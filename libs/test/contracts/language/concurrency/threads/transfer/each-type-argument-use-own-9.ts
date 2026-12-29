import { Arc } from "common:arc";
class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
function see(n: int32): int32 { return n; }
function f(s: owned<Arc<P>>): void { const j = move((): int32 => { see(s.value.n); const q = s.clone(); return 1; }); }
export function main(): void {}