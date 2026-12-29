import { ClassType, ConstructorAst, FunctionAst, TypeAst, TypeReference } from "common:ast";
class Pair { a: int32; b: int32; constructor(a: int32) { this.a = a; this.b = 1; } }
function inspect(t: TypeAst): string {
    if (!is<ClassType>(t)) return "other";
    const c: borrow<ConstructorAst | null> = t.construction;
    if (c === null) return "none";
    return `${t.fields.len()}:${c.inputs[0].name}:${c.missing[0].name}`;
}
const answer = comptime(inspect(ast<Pair>()));
export function run(): string { return answer; }