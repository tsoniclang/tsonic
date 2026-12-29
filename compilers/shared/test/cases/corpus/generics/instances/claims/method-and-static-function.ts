interface Source<T> { next(): T; }
class Ones implements Source<int32> { constructor() {} next(): int32 { return 1; } }
class A { constructor() {} read<T>(source: Source<T>): origins<T, source> { return source.next(); } static read<T, S extends Source<T>>(source: S): T { return source.next(); } }
export function run(): int32 { return new A().read(new Ones()) + A.read(new Ones()); }