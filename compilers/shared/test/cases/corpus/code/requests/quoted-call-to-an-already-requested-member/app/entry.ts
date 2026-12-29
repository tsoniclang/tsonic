import { FunctionAst, TypeAst, TypeReference } from "foreign";
import { S } from "g";
function get(s: S): int32 { return s.get(); }
export function run(): int32 {
    const s = new S(7);
    return get(s) + code<(s: S) => int32>({ text: "s => s.get()", types: [] })(s);
}