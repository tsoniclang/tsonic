import { FunctionAst, TypeAst, TypeReference } from "foreign";
class View { readonly text: borrow<string, text>; constructor(text: string) { this.text = text; } }
function count(type: TypeAst): uint32 { return 1; }
export function run(): uint32 { return comptime(count(ast<View>())); }