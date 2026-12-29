function count(data: int32[]): uint32 { return data.len(); }
export function run(data: Slice<int32>): uint32 { return count(data); }