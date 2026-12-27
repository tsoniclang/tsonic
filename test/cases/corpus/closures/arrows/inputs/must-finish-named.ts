class T { constructor() { } @finish end(this: owned<T>): void { } }
function each(call: (a: int32, t: owned<T>) => int32): int32 { return call(1, new T()); }
export function run(): int32 { return each((a, t) => a); }