class P { v: int32; constructor(v: int32) { this.v = v; } }
function at(p: P): borrow<P> { return p; }
function take(p: owned<P>): void {}
function f(p: P): void { take(at(p)); }
export function main(): void {}