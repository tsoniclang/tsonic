import { FunctionAst, TypeAst, TypeReference } from "foreign";
export function run(): int32 { const f = code<(x: int32) => int32>({ text: "(x) => \"é€😀\" /* é */", types: [] }); return f(1); }