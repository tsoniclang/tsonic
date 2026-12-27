function f<T extends int32 | int8>(x: T, y: T): T { return checked(x + y); }
export function run(): int32 { try { return int32(f(int8(100), int8(100))); } catch { return -1; } }