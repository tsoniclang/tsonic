function total(x: Slice<string>): uint32 { return x.len(); }
export function run(): uint32 { return total(comptime(["b"])); }
