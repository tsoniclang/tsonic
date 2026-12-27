function count(type: TypeAst): uint32 { return 1; }
export function run(): uint32 { return comptime(count(ast<TypeAst>())); }