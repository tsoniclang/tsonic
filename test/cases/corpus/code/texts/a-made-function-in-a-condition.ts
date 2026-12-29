import { FunctionAst, TypeAst, TypeReference } from "foreign";
function text(): string { return "x => x + 1"; }
export function run(): string {
    const f = code<(x: int32) => int32>({ text: comptime(text()), types: [] });
    if (f(1) > 1) return "big";
    return "small";
}