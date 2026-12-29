import { FunctionAst, TypeAst, TypeReference } from "foreign";
class K { constructor() {} }
export function run(k: K): int32 { return code<(k: K) => int32>({ text: "k => k.other()", types: [] })(k); }