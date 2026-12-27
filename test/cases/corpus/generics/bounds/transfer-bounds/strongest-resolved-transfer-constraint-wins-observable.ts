function first<T extends ImplicitlyCopyable & Copyable & Movable>(item: T): T { return item; }
function second<T extends Movable & Copyable & ImplicitlyCopyable>(item: T): T { return item; }
export function run(n: int32): int32 { return first(n) * 10 + second(n + 1); }