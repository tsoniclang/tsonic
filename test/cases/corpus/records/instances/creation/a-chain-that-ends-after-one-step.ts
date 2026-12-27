function grow<T>(x: T): int32 { if (has<{ v: int32 }>(x)) { return 1 + grow<T[]>([]); } return 0; }
export function run(): int32 { return grow({ v: 1 }); }