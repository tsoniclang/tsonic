function sum(a: Slice<int32>): int32 { let n: int32 = 0; for (const x of a) n += x; return n; }
function own(a: owned<int32[]>): uint32 { return a.count; }
export function run(): int32 { const a = [1, 2]; return sum([...a, 3]) * 10 + int32(own([...a, 3])); }