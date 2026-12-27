function make(): int32[] { return [1]; }
export function run(): int32 { const [a, b] = make(); return a + b; }