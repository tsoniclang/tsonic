import { FunctionAst, TypeAst, TypeReference } from "foreign";
export function run(): int32 { const /* é */ f = code<(x: int32) => int32>({ text: "(x) => /* é€😀 */ nope", types: [] }); return f(1); }