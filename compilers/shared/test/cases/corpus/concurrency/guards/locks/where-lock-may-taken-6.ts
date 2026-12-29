class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
function* f(): Sequence<P> { yield new P(1); }
function g(): void { const s = f(); }
export function main(): void {}