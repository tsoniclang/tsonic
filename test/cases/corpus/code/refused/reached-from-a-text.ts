import { FunctionAst, TypeAst, TypeReference } from "foreign";
function helper(): int32 { return code<() => int32>({ text: "() => 4", types: [] })(); }
function text(): { text: string, types: TypeReference[] } { return { text: helper() === 4 ? "() => 1" : "() => 2", types: [] }; }
export function run(): int32 { return code<() => int32>(text())(); }