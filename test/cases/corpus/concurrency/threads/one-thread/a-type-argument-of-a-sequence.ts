class View implements Copyable { n: borrow<int32, n>; constructor(n: int32) { this.n = n; } }
function* items<T extends Copyable>(value: owned<T>): Sequence<int32> { yield 1; }
export function run(n: int32): Sequence<int32> { return items<View>(new View(n)); }