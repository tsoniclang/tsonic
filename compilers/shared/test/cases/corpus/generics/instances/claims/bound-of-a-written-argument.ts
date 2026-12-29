interface Source<T> { next(): T; }
class Ones implements Source<int32> { constructor() {} next(): int32 { return 1; } }
function of<S extends Source<T>, T>(source: S): T { return source.next(); }
export function run(): int32 { return of<Ones>(new Ones()); }