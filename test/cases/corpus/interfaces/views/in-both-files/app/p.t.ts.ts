export function sum(items: Slice<int32>): int32 { let all: int32 = 0; for (const item of items) all = all * 10 + item; return all; }
function known(): int32 { const items: int32[] = [3, 4]; return sum(items) * 100 + sum([1, 2]); }
export const both: int32 = known();
export function run(): int32 { const items: int32[] = [5]; return sum(items) + both; }
