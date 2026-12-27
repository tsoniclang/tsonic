function use<T extends ImplicitlyCopyable, U extends ImplicitlyCopyable>(arg: T, f: (x: T) => U): origins<U, f> { return f(arg); }
export function run(): int32 { return use(5, x => later(x)); }
function later(x: int32) { return x + 1; }