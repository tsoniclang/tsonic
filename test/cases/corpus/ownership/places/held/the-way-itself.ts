function set(n: mut<int32>): uint32 { n = 5; return 0; }
export function run(): int32 { let xs: int32[] = [1, 2]; let list: mut<int32[]> = xs; return list[set(list[0])]; }