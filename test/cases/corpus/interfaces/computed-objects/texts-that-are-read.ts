function total(x: Indexed<string>): uint32 { return x.count(); }
export function run(): uint32 { return total(comptime(["b"])); }