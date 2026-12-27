function total(x: Indexed<int32>): uint32 { return x.count(); }
export function run(): uint32 { return total(comptime([1, 2])); }