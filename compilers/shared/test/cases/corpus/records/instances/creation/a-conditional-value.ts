function grow<T>(x: T, n: int32): int32 { return (n > 0 ? has<{ v: int32 }>(x) : false) ? grow<T[]>([], n) + 1 : 3; }
export function run(): int32 { return grow(1, 1) * 10 + grow({ v: 2 }, 1); }