function p<T extends float32 | float64>(x: T): T { return x ** 2; }
export function run(): int32 { const a = p<float64>(3); return 1; }