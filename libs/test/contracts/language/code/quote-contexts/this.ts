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
function holds(test: ast<(n: int32) => boolean>): string { return comptime(shown(test)); }
class Box<T> {
    value: T;
    yes: boolean;
    constructor(value: owned<T>) { this.value = move(value); this.yes = true; }
    text(): string { return holds(n => this.yes); }
}
export function run(): string { return new Box<int32>(1).text() + new Box<string>("a").text(); }