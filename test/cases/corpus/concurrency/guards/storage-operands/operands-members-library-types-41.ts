class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
function* f(): Sequence<P> { const p = new P(1); yield move(p); }
export function main(): void {}