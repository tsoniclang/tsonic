interface Source<T> { next(): T; }
class Ones implements Source<int32> { constructor() {} next(): int32 { return 1; } }
function text<T extends { x: int32 }>(source: Source<T>): int32 { return 1; }
export function run(): int32 { return text(new Ones()); }