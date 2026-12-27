class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
function see(n: int32): int32 { return n; }
function f(s: Shared<P>): void { const w = s.weak(); const u = w.upgrade(); if (u !== null) see(u.value.n); const c = copy(s); const d = copy(w); }
export function main(): void {}