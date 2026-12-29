import { FunctionAst, TypeAst, TypeReference } from "foreign";
class A { readonly x: int32; constructor() { this.x = 1; this.x = code<() => int32>({ text: "() => 2", types: [] })(); } }
export function run(): int32 { return new A().x; }