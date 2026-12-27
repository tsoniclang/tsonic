class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
function f(w: P | null): void { if (w !== null) { const k = (): int32 => w.n; } }
export function main(): void {}