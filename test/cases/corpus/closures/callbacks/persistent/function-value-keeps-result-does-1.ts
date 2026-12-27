class V implements Copyable { v: borrow<int32, x>; constructor(x: int32) { this.v = x; } }
function f(k: (v: owned<V>) => void, n: int32): void { k(new V(n)); }
export function main(): void {}