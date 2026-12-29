interface Source<T> { next(): T; }
class Ones implements Source<int32> { constructor() {} next(): int32 { return 1; } }
function f<T>(source: Source<T>, name: string): T { return source.next(); }
export function run(): int32 { return f(new Ones(), true); }