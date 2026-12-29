class P { v: int32; constructor(v: int32) { this.v = v; } }
function at(p: P): borrow<P> { return p; }
function f(p: P): P { return at(p); }
export function main(): void {}