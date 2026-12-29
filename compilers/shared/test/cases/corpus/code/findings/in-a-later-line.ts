import { FunctionAst, TypeAst, TypeReference } from "foreign";
export function run(): void { const f = code<(x: int32) => int32>({ text: "x => {\n    const y = x;\n    return z;\n}", types: [] }); }