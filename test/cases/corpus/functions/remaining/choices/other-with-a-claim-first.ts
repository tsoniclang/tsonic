interface Source<T> { next(): T; }
class One implements Source<int32> { constructor() {} next(): int32 { return 1; } }
function outer<T>(s: Source<T>, f: () => int32): int32 { return f(); }
function inner<T>(s: Source<T>): int32 { return 1; }
function inner(...s: Slice<One>): int32 { return 2; }
export function run(): int32 { return outer(new One(), () => inner(new One())); }