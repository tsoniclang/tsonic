import { FunctionAst, TypeAst, TypeReference } from "foreign";
export function run(): int32 {
    const first = code<(x: int32) => int32>({ text: "x => x + 1", types: [] });
    const second = code<(x: int32) => int32>({ text: "x => x + 1", types: [] });
    return first(1) * second(2);
}