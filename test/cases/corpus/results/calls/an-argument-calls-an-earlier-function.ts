function later(x: int32) { return x + 1; }
function use<T extends Copy, U extends Copy>(arg: T, f: (x: T) => U): origins<U, f> { return f(arg); }
export function run(): int32 { return use(5, x => later(x)); }