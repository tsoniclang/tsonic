interface S { area(): int32; }
export function e<T extends S>(t: owned<T>): int32 { t.area(); return 1; }