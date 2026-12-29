function use<T extends Copy, U extends Copy>(a: T, call: (a: T) => U): origins<U, call> { return call(a); }
export function run(): int32 { use(1, x => x.name); return 1; }