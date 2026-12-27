const array: int32[5] | null = new int32[5]();
function read(x: int32[5] | null): int32 { return x === null ? 1 : x[3]; }
export function run(): int32 { return read(array); }