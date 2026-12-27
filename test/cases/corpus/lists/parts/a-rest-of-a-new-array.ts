function make(): int32[3] { return [1, 2, 3]; }
export function run(): int32 { const [a, ...others] = make(); return others.count === 2 ? others[1] * 10 + a : 0; }