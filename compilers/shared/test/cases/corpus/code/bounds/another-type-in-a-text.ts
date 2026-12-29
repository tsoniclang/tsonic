import { FunctionAst, TypeAst, TypeReference } from "foreign";
export function run(): string { return code<(x: int32) => string>({ text: "x => x", types: [] })(1); }