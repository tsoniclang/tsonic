import { FunctionAst, TypeAst, TypeReference } from "foreign";
class Holder<T extends Clone> { n: int32; constructor() { this.n = 1; } }
export function run(): int32 { return code<() => int32>({ text: "() => new Holder<int32>().n", types: [] })(); }