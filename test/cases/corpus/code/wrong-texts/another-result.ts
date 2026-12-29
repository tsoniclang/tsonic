import { FunctionAst, TypeAst, TypeReference } from "foreign";
export function run(): void { const f = code<(x: int32) => int32>({ text: "(x): string => \"a\"", types: [] }); }