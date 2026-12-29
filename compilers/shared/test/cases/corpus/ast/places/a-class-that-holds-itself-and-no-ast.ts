import { FunctionAst, TypeAst, TypeReference } from "foreign";
class Tree { inside: Tree[]; name: string; constructor() { this.inside = []; this.name = "x"; } }
function size(type: TypeAst): uint32 { return 1; }
export function run(): string { const t: Tree = new Tree(); return `${t.name}${comptime(size(ast<Tree>()))}`; }