function grow<T>(x: T): int32 { if (is<string>(x)) return grow<T[]>([]); return 2; }
export function run(): int32 { return grow(1) * 10 + grow("a"); }