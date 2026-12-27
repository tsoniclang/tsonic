function total(data: Slice<int32>): uint32 { return data.count; }
export function run(data: int64[]): uint32 { return total(data); }