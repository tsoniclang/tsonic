function one<T extends ImplicitlyCopyable>(step: (x: T) => int32, value: T): int32 { return step(value); }
export function f(): int32 { return one((x => x + 1), 3) + one(move(x => x + 1), 3); }