const a: int32[] = [1, 2];
const b: int32[] = [0, ...a, 3];
export function run(): int32 { return b[0] * 1000 + b[1] * 100 + b[2] * 10 + b[3]; }