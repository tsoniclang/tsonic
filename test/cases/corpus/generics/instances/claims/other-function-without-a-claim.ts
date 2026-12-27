interface Source<T> { next(): T; }
class Ones implements Source<int32> { constructor() {} next(): int32 { return 1; } }
function first<T>(source: Source<T>): T { return source.next(); }
function g(f: () => int32): int32 { return 1; }
function g(f: () => string): int32 { return 2; }
export function run(): int32 { return g(() => first(new Ones())); }