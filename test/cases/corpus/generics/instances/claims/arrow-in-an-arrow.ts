interface Source<T> { next(): T; }
class Ones implements Source<int32> { constructor() {} next(): int32 { return 1; } }
function first<T>(source: Source<T>): T { return source.next(); }
function apply<T>(f: () => T): T { return f(); }
function apply(f: () => string, n: int32): string { return f(); }
export function run(): int32 { return apply(() => apply(() => first(new Ones()))); }