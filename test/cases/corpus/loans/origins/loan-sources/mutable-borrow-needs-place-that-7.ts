class P { v: int32; constructor(v: int32) { this.v = v; } }
function f(p: mut<P>): void { const r: borrow<P> = p; let a: mut<int32> = r.v; }
export function main(): void {}