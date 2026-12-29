import { FunctionAst, TypeAst, TypeReference } from "foreign";
function text(): { text: string, types: TypeReference[] } { throw new Error("no text"); }
export function run(): int32 { return code<() => int32>(text())(); }