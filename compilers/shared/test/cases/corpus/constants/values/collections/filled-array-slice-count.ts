const row: int32[3] = new int32[3]();
const result = row.slice(1).len();
export function run(): uint32 { return result; }