function make(): int32[] { return [1, 2]; }
export function run(): uint32 { const [a, b, ...others] = make(); return others.count; }