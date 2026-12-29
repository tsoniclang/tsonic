function s<T extends int32 | uint8>(x: T): T { return x >>> 7; }
export function run(): int32 { return s<int32>(-1) + int32(s<uint8>(255)); }