interface Source<T> { next(): T; }
class Ones implements Source<int32> { constructor() {} next(): int32 { return 1; } }
function first<T>(source: Source<T>): T { return source.next(); }
class Words implements Source<string> { constructor() {} next(): string { return "w"; } }
function g(f: () => int32): int32 { return 10 + f(); }
function g(f: () => string): int32 { return 2; }
export function run(): int32 { return g(() => first(new Ones())) * 100 + g(() => first(new Words())); }