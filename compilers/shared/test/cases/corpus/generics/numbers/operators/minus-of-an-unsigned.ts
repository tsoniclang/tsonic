function f<T extends int32 | uint32>(x: T): T { return -x; }
export function run(): uint32 { return f(uint32(1)); }