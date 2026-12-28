function grow(list: mut<int32[]>): uint32 { list.push(3); return 1; }
export function run(): int32 { let xs: int32[] = [1, 2]; let list: mut<int32[]> = xs; return xs[grow(list)]; }