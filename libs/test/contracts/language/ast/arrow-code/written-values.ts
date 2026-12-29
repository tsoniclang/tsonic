import { BasicType, ExpressionAst, FieldRead, FunctionAst, InputRead, OperationAst, TypeAst, TypeReference, UnionType, WrittenValue } from "common:ast";
import { join } from "common:text";
function kind(r: TypeReference): string {
    const type = ast(r);
    if (is<BasicType>(type)) return type.name;
    if (is<UnionType>(type)) return kind(type.members[0]) + (type.absent ? "?" : "");
    return "other";
}
function term(e: ExpressionAst): string {
    if (is<InputRead>(e)) return e.position === 0 ? "a" : "b";
    if (is<FieldRead>(e)) return term(e.object) + "." + e.name + ":" + kind(e.type);
    if (is<WrittenValue>(e)) return e.text + ":" + kind(e.type);
    if (!is<OperationAst>(e)) throw new Error("no form");
    let inputs: string[] = [];
    for (const input of e.inputs) inputs.push(term(input));
    return e.name + "(" + inputs.join(",") + "):" + kind(e.type);
}
function shown(test: FunctionAst): string { return term(test.result); }
type Row = { n: int32, m: int32, f: float64, t: string, score: float64 | null, name: string | null, big: int64, tiny: int8, on: boolean };
function w<R>(test: ast<(row: Row) => R>): string { return comptime(shown(test)); }
export function run(): string {
    let all: string[] = [];
    all.push(w<int8>(u => -128));
    all.push(w<float64>(u => -0.0));
    all.push(w<uint64>(u => 18446744073709551615));
    all.push(w<boolean>(u => true));
    all.push(w<string>(u => 'a\'b'));
    return all.join(" ");
}