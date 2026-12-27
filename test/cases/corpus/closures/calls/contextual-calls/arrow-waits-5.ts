function two<T extends ImplicitlyCopyable, U extends ImplicitlyCopyable>(value: T, step: (x: T) => U, next: (y: owned<U>) => int32): int32 { return next(step(value)); }
export function f(): int32 { return two(true, x => x, y => 3); }
export function main(): void {}