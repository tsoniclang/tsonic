interface Source<T> { next(): T; }
class Deep implements Source<Ones> { constructor() {} next(): Ones { return new Ones(); } }
class Ones implements Source<int32> { constructor() {} next(): int32 { return 1; } }
function deep<A extends Source<B>, B extends Source<C>, C>(a: A): int32 { return 1; }
export function run(): int32 { return deep(new Deep()); }