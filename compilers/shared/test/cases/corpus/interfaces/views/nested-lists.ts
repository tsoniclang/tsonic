function cells(rows: Slice<int32[]>): uint32 { let all: uint32 = 0; for (const row of rows) { const seen: borrow<Slice<int32>> = row.slice(0); all = all + seen.len(); } return all; }
export function run(): uint32 { const rows: int32[][] = [[1, 2], [3]]; return cells(rows); }
