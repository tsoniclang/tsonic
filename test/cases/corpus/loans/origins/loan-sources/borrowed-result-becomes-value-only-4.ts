class P { v: int32; constructor(v: int32) { this.v = v; } }
function n(p: mut<P>): mut<int32> { return p.v; }
function f(p: mut<P>): void { const a: int32 = n(p); }
export function main(): void {}