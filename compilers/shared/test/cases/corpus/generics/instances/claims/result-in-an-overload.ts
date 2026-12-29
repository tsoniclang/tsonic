interface Source<T> { next(): T; }
class Ones implements Source<int32> { constructor() {} next(): int32 { return 1; } }
function first<T>(source: Source<T>): T { return source.next(); }
function apply<T>(f: () => T): T { return f(); }
function apply<T>(f: () => T, n: int32): T { return f(); }
export function run(): int32 { return apply(() => first(new Ones())) + apply(() => first(new Ones()), 2); }