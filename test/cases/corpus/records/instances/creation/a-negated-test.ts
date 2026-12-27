function grow<T>(x: T): int32 { if (!has<{ v: int32 }>(x)) return 0; return 1 + grow<T[]>([]); }
export function run(): int32 { return grow(1) * 10 + grow({ v: 1 }); }