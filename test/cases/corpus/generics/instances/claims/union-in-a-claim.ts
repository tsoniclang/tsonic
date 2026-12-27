interface Source<T> { next(): T; }
class Some implements Source<int32 | null> { constructor() {} next(): int32 | null { return 6; } }
function some<T extends Copyable>(source: Source<T | null>): int32 { return source.next() === null ? 1 : 6; }
export function run(): int32 { return some(new Some()); }