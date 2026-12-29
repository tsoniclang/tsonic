type Row = { self: int32[], self_1: int32[] };
function take(row: owned<Row>): int32 { return row.self[0] * 10 + row.self_1[0]; }
export function run(n: int32): int32 { return take({ self: [n], self_1: [7] }); }