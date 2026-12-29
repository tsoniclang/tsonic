export function run(items: int32[], part: Slice<int32>): int32 { let all: int32 = 0; for (const item of items) all = all + item; for (const item of part) all = all + item; return all; }
