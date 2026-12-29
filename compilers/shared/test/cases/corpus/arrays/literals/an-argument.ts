function sum(a: float32[3]): float32 { return a[0] + a[1] + a[2]; }
export function run(): float32 { return sum([1, 2.5, 3]); }