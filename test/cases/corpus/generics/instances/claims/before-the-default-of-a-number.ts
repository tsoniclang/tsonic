interface Source<T> { next(): T; }
class Long implements Source<int64> { constructor() {} next(): int64 { return 5; } }
function plus<T extends int32 | int64>(source: Source<T>, n: T): T { return source.next() + n; }
export function run(): boolean { return plus(new Long(), 5_000_000_000) === 5_000_000_005; }