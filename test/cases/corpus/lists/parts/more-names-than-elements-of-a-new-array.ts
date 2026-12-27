function make(): int32[2] { return [1, 2]; }
export function run(): int32 { const [a, b, c] = make(); return a; }