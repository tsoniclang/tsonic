import { FunctionAst, TypeAst, TypeReference } from "foreign";
function made(): int32 { return code<(x: int32) => int32>({ text: "x => x + 1", types: [] })(2); }
export function run(): int32 { const type = ast<int32>(); return made(); }