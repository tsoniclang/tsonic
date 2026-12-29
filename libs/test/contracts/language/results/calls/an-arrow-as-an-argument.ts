import { byteCount } from "common:text";
function map<T extends Copy, U extends Copy>(x: T, y: U, call: (x: T) => U, n: int32): origins<U, call> { if (n === 0) return call(x); const back = map(y, x, z => x, 0); return map(back, y, call, 0); }
export function run(n: int32): int32 { return map("abc", 1, s => int32(s.byteCount()), n); }