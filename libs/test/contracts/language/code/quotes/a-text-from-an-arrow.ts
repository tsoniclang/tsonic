import { ExpressionAst, FieldRead, FunctionAst, InputRead, OperationAst, TypeAst, TypeReference, WrittenValue } from "common:ast";
type Text = { text: string, types: TypeReference[] };
function sign(name: string): string { if (name === "greater") return ">"; if (name === "less") return "<"; if (name === "greaterOrEqual") return ">="; throw new Error(name); }
function plain(e: ExpressionAst): string { if (is<InputRead>(e)) return "a"; if (is<WrittenValue>(e)) return e.text; if (is<FieldRead>(e)) return plain(e.object) + "." + e.name; if (is<OperationAst>(e)) return plain(e.inputs[0]) + " " + sign(e.name) + " " + plain(e.inputs[1]); throw new Error("no form"); }
function written(test: FunctionAst): Text { return { text: "a => " + plain(test.result), types: [] }; }
function holds<T>(test: ast<(n: T) => boolean>): (n: T) => boolean { return code<(n: T) => boolean>(written(test)); }
function adult<T extends int32 | int64>(value: T): boolean { return holds<T>(n => n >= 18)(value); }
class User { age: int32; constructor(age: int32) { this.age = age; } }
export function run(): string { const low = holds<int32>(n => n > 18); const high = holds<int32>(n => n > 65); return `${low(20)} ${high(20)} ${holds<User>(n => n.age >= 18)(new User(18))} ${adult<int64>(18)} ${adult<int32>(17)}`; }