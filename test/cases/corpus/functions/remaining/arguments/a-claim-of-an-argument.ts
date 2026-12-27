interface Source<T> { next(): T; }
class One implements Source<int32> { constructor() {} next(): int32 { return 1; } }
function ask<T>(s: Source<T>, ...others: Slice<T>): uint32 { return others.count; }
export function run(): uint32 { return ask(new One(), 1, 2); }