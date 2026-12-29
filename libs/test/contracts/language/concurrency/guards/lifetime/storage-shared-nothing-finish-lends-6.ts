import { Arc } from "common:arc";
class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
function see(n: int32): int32 { return n; }
function f(s: Arc<P>): void { const w = s.downgrade(); const u = w.upgrade(); if (u !== null) see(u.value.n); const c = s.clone(); const d = w.clone(); }
export function main(): void {}