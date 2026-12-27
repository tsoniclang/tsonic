interface Source<T> { next(): T; }
class A implements Source<int32>, Copyable { constructor() {} next(): int32 { return 1; } }
function f<T>(source: Source<T>, n: T): int32 { return 5; }
export function run(): int32 { return f(new A(), 5); }