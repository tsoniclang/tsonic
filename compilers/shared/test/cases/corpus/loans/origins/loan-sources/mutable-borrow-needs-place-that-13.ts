class P { v: int32; constructor(v: int32) { this.v = v; } }
function at(p: P): borrow<int32> { return p.v; }
function f(p: P): void { let a: mut<int32> = at(p); }
export function main(): void {}