function f<T extends int32 | uint8>(x: T): uint8 { return checked(uint8(x)); }
export function run(): int32 { try { return int32(f(int32(300))); } catch { return -1; } }