class T { constructor() { } @finish end(this: owned<T>): void { } }
function each(call: (t: owned<T>) => int32): int32 { return call(new T()); }
export function run(): int32 { return each(() => 1); }