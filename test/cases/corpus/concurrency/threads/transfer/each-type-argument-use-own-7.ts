class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
function f(s: Shared<P>): void { const j = move((): int32 => s.value.n); }
export function main(): void {}