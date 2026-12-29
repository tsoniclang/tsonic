import { Arc } from "common:arc";
class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
function f(s: Arc<P | null>): int32 { if (s.value !== null) { return s.value.n; } return 1; }
export function main(): void {}