function f<T>(x: T): int32 { if (has<{ age: int32 }>(x)) {} return x.age; }
export function run(): int32 { return f<int32>(2); }