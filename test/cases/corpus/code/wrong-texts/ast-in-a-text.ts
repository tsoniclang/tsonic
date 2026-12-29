import { FunctionAst, TypeAst, TypeReference } from "foreign";
export function run(): void { const f = code<(x: int32) => int32>({ text: "x => { const t = ast<int32>(); return x; }", types: [] }); }