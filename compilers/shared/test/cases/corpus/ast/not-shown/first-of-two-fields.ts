import { FunctionAst, TypeAst, TypeReference } from "foreign";
class Both { a: int32; b: Task<int32>; c: () => int32; constructor(b: owned<Task<int32>>, c: owned<() => int32>) { this.a = 1; this.b = move(b); this.c = move(c); } }
function count(type: TypeAst): uint32 { return 1; }
export function run(): uint32 { return comptime(count(ast<Both>())); }