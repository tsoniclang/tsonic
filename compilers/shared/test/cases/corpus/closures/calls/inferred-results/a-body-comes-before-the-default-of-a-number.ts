function pick<U extends Copy>(a: U, call: () => U): origins<U, a | call> { return call(); }
export function run(): int32 { const r: int64 = pick(1, () => int64(2)); return r === int64(2) ? 1 : 0; }