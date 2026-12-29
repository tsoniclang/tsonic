function part<T extends int8 | int32>(x: T): T { return 1 / (x * 4); }
function f<T extends int8 | int32>(x: T): uint32 { return comptime(uint32(part<T>(64))); }
export function run(): uint32 { return f(int32(1)); }