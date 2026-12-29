function total(x: Slice<int32>): uint32 { return x.len(); }
export function run(): uint32 { return total(comptime([1, 2])); }
