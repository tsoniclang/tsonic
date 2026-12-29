import { FunctionAst, TypeAst, TypeReference } from "foreign";
export function run(): void { const f = code<(x: int32[]) => int32>({ text: "(x: mut<int32[]>) => 1", types: [] }); }