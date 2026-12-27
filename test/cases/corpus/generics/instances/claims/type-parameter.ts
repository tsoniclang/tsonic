interface Source<T> { next(): T; }
class Ones implements Source<int32> { constructor() {} next(): int32 { return 1; } }
function first<T>(source: Source<T>): T { return source.next(); }
function outer<S extends Source<string>>(source: S): string { return first(source); }
class A implements Source<string> { constructor() {} next(): string { return "a"; } }
export function run(): string { return outer(new A()); }