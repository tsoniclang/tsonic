import { BasicType, FunctionAst, TypeAst, TypeReference } from "common:ast";
function text(type: TypeAst): { text: string, types: TypeReference[] } {
    if (is<BasicType>(type) && type.name === "int32") return { text: "x => 1", types: [] };
    throw new Error("only for int32");
}
function f<T extends int32 | float64>(x: T): int32 {
    if (is<int32>(x)) return code<(x: T) => int32>(text(ast<T>()))(x);
    return 2;
}
export function run(): int32 { return f<int32>(5) * 10 + f<float64>(5); }