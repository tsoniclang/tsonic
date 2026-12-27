function count(type: TypeAst): uint32 { return 1; }
export function run(): uint32 { return comptime(count(ast<{ a: int8, b: int16, c: { d: int32, e: int64 } }>())); }