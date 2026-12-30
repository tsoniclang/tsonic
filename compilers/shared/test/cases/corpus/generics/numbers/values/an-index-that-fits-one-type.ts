import { wrappingMultiply } from "lang:arithmetic";
function f<T extends int8 | int32>(x: T, xs: int32[4]): int32 { const b: T = 64; return xs[uint32(wrappingMultiply(b, 4))]; }
export function run(): int32 { return f(int8(1), [5, 6, 7, 8]); }