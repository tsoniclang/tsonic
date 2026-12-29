const items: int32[] = [1, 2, 3];
function sum(data: Slice<int32>): int32 { let all: int32 = 0; for (const item of data.slice(1)) { all += item; } return all; }
const total: int32 = sum(items);
export function run(): int32 { return total; }