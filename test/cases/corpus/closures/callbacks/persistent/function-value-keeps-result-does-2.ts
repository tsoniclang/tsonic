class V implements Copyable { v: borrow<int32, x>; constructor(x: int32) { this.v = x; } }
function f(k: (v: V) => void, n: int32): void { const v = new V(n); k(v); }
export function main(): void {}