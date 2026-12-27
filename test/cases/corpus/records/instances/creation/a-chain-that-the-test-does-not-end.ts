function grow<T>(x: T): int32 { if (has<{ v: int32 }>(x)) return 1; return grow<T[]>([]); }
export function main(): void { grow(1); }