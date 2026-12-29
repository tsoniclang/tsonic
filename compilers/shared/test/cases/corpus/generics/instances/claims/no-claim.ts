interface Source<T> { next(): T; }
function first<T>(source: Source<T>): T { return source.next(); }
class A { constructor() {} }
export function run(): int32 { return first(new A()); }