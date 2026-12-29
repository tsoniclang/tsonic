function f<T extends int32 | float64>(x: T): uint8 { return uint8(x); }
export function run(): uint8 { return f(int32(300)); }