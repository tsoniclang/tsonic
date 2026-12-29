interface Source<T> { next(): T; }
class A implements Source<int32> { constructor() {} next(): int32 { return 6; } }
class B implements Source<string> { constructor() {} next(): string { return ""; } }
function f<X extends Source<int32> | Source<int32>>(x: X): int32 { return x.next(); }
export function run(): int32 { return f(new B()); }