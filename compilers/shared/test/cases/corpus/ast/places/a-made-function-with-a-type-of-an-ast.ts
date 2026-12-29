import { FunctionAst, TypeAst, TypeReference } from "foreign";
export function run(): void { const f = code<(type: TypeAst) => string>({ text: "type => \"\"", types: [] }); }