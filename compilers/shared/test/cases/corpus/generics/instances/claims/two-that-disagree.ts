interface Source<T> { next(): T; }
class Ones implements Source<int32> { constructor() {} next(): int32 { return 1; } }
class Long implements Source<int64> { constructor() {} next(): int64 { return 5; } }
function both<T>(a: Source<T>, b: Source<T>): int32 { return 1; }
export function run(): int32 { return both(new Ones(), new Long()); }