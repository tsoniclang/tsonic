class View { r: borrow<int32, r>; constructor(r: int32) { this.r = r; } }
function two<T extends ImplicitlyCopyable, U>(value: T, step: (x: T) => U, next: (y: owned<U>) => int32): int32 { return next(step(value)); }
export function f(): int32 { return two(int32(4), (x: int32): origins<View, x> => new View(x), (y: owned<View>): int32 => 3); }
export function main(): void {}