interface Source<T> { next(): T; }
class Ones implements Source<int32> { constructor() {} next(): int32 { return 1; } }
function map<T extends Copyable, U>(source: Source<T>, f: (x: T) => U): origins<U, source | f> { return f(source.next()); }
export function run(): string { return map(new Ones(), x => `${x + 1}`); }