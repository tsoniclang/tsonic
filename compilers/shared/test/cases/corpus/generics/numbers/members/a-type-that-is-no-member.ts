function f<T extends int32 | float64>(x: T): T { return x; }
export function run(): uint32 { return f<uint32>(1); }