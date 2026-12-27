class R { n: int32; constructor(n: int32) { this.n = n; } @drop end(this: mut<R>): void { } }
function f(p: owned<R>): void { move(p); const k = (): int32 => p.n; }
export function main(): void {}