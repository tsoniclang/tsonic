class V implements Copyable { v: borrow<int32, x>; constructor(x: int32) { this.v = x; } }
function f(v: owned<V>): void { new Mutex<V>(move(v)); }
export function main(): void {}