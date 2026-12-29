import { FunctionAst, TypeAst, TypeReference } from "foreign";
function made(): int32 { return code<(x: int32) => int32>({ text: "x => x + 1", types: [] })(2); }
class A { readonly x: int32; constructor() { this.x = 1; this.x = 2; } }
export function run(): int32 { return new A().x + made(); }