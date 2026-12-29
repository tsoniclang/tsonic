import { FunctionAst, TypeAst, TypeReference } from "foreign";
class Inner { private act: () => int32; constructor(act: owned<() => int32>) { this.act = move(act); } }
class Middle { private inner: Inner[]; constructor(inner: owned<Inner[]>) { this.inner = move(inner); } }
class Outer { middle: Middle; constructor(middle: owned<Middle>) { this.middle = move(middle); } }
function count(type: TypeAst): uint32 { return 1; }
export function run(): uint32 { return comptime(count(ast<{ list: Outer[] }>())); }