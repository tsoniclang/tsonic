interface Source<T> { next(): T; }
class Ones implements Source<int32> { constructor() {} next(): int32 { return 1; } }
function first<T>(source: Source<T>): T { return source.next(); }
function g(s: string, f: () => int32): int32 { return 1; }
function g(n: int32, f: () => int32): int32 { return 2; }
export function run(): int32 { return g(3, () => first(new Ones())); }