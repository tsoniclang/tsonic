import { Arc } from "common:arc";
class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
function f(s: Arc<P>): void { const w = s.downgrade(); const k = (): int32 => s.value.n; k(); const j = move((): int32 => s.value.n); }
export function main(): void {}