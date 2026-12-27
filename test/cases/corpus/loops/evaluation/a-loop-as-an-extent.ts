function sum(items: int32[]): uint32 { let all: uint32 = 0; for (const item of items) all = all + 1; return all; }
const size: uint32 = comptime(sum([1, 2, 3]));
export function run(): int32 { const values: int32[size] = [1, 2]; return values[0]; }