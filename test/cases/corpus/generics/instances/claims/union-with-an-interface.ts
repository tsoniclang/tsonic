interface Source<T> { next(): T; }
class Ones implements Source<int32> { constructor() {} next(): int32 { return 1; } }
function kind<T>(source: Source<T> | null): int32 { return 4; }
export function run(): int32 { return kind(new Ones()); }