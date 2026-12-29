import { BasicType, ExpressionAst, FieldRead, FunctionAst, InputRead, OperationAst, RecordType, TypeAst, TypeReference, WrittenValue } from "common:ast";
type Text = { text: string, types: TypeReference[] };
function term(e: ExpressionAst): string {
    if (is<InputRead>(e)) return e.position === 0 ? "a" : "b";
    if (is<FieldRead>(e)) return term(e.object) + "." + e.name;
    if (is<WrittenValue>(e)) return e.text;
    if (is<OperationAst>(e)) return "(" + term(e.inputs[0]) + " " + e.name + " " + term(e.inputs[1]) + ")";
    throw new Error("no form");
}
function kind(r: TypeReference): string {
    const type = ast(r);
    if (is<BasicType>(type)) return type.name;
    if (is<RecordType>(type)) return "{" + type.fields[0].name + "}";
    return "other";
}
function shown(test: FunctionAst): string { return kind(test.inputs[0]) + ":" + term(test.result); }
class Query<T> { constructor() {} where(test: ast<(n: T) => boolean>): string { return comptime(shown(test)); } }
export function run(): string { const q = new Query<int32>(); const r = new Query<int64>(); return q.where(n => n > 1) + q.where(n => n > 2) + r.where(n => n > 1); }