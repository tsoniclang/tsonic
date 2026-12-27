function pick<T extends ImplicitlyCopyable, U extends ImplicitlyCopyable>(x: T, y: U, n: int32): boolean { return n === 0 ? is<string>(x) : pick<U>(y, x, n - 1); }
function use<T extends ImplicitlyCopyable, U extends ImplicitlyCopyable>(x: T, y: U) { return pick<U>(y, x, 0); }
export function run(): boolean { return use(1, "a"); }