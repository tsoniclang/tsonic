interface Source<T> { next(): T; }
class Ones implements Source<int32> { constructor() {} next(): int32 { return 1; } }
function all<T, S extends Source<T>>(source: S): T { return source.next(); }
export function run(): int32 { const s: Source<int32> = new Ones(); return all<int32, Ones>(new Ones()) + f(s); }
function f(s: Source<int32>): int32 { return s.next(); }