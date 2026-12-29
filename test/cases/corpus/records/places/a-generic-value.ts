function second<T extends Copy & { k: int32 }>(x: T, y: T): int32 { let a = x; let b = y; [a, b] = [b, a]; return a.k * 10 + b.k; }
export function run(): int32 { return second({ k: 1 }, { k: 2 }); }