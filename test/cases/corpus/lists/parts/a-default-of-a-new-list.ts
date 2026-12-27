function make(): int32[] { return [1]; }
export function run(): int32 { const [a, b = a + 8] = make(); return a * 10 + b; }