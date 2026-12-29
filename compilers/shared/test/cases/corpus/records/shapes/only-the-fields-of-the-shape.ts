function f<T>(x: T): int32 { if (has<{ age: int32 }>(x)) return x.name; return 0; }
export function run(): int32 { return f<int32>(2); }