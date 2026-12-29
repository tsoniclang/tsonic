function use<T extends Copy, U extends Copy>(a: T, call: (a: T) => U): origins<U, call> { return call(a); }
export function run(): int32 { return use(1, a => a > 0) ? 3 : 4; }