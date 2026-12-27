function make(): int32[] { return [1, 2, 3, 4]; }
export function run(): int32 { const [a, , ...others] = make(); return others[0] * 100 + others[1] * 10 + a; }