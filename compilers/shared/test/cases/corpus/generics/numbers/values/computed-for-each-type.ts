import { wrappingMultiply } from "lang:arithmetic";
function four<T extends int8 | int32>(x: T): T { return wrappingMultiply(x, 4); }
function f<T extends int8 | int32>(x: T): uint32 { return comptime(uint32(four<T>(64))); }
export function run(): int32[] { return [int32(f(int32(1))), int32(f(int8(1)))]; }