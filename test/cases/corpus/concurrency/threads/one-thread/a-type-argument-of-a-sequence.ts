class View implements Clone { n: borrow<int32, n>; constructor(n: int32) { this.n = n; } }
function* items<T extends Clone>(value: owned<T>): Sequence<int32> { yield 1; }
export function run(n: int32): Sequence<int32> { return items<View>(new View(n)); }