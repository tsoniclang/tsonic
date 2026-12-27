interface Source<T> { next(): T; }
class Ones implements Source<int32> { constructor() {} next(): int32 { return 1; } }
function f<T>(source: Source<T>): int32 { return 1; }
function f<T, S extends Source<T>>(source: S): int32 { return 2; }
export function run(): int32 { return f(new Ones()); }