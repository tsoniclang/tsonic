class T { constructor() { } @finish end(this: owned<T>): void { } }
function each<U>(value: owned<U>, call: (a: int32, value: owned<U>) => int32): int32 { return call(1, move(value)); }
export function run(): int32 { return each(3, a => a) + each(new T(), a => a); }