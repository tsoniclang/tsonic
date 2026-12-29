class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
function f(p: P): void { const q: borrow<int32> = p.n; const k = move((): int32 => q); }
export function main(): void {}