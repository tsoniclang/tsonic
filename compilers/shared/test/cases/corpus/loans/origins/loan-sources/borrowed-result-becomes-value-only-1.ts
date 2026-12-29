class P { v: int32; constructor(v: int32) { this.v = v; } }
function n(p: P): borrow<int32> { return p.v; }
function take(n: owned<int32>): void {}
function f(p: P): void { const a: int32 = n(p); take(n(p)); }
export function main(): void {}