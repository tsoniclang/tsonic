import { BasicType, ClassType, FunctionAst, ListType, RecordType, TypeAst, TypeReference } from "common:ast";
import { join } from "common:text";
type Text = { text: string, types: TypeReference[] };
function printer(type: TypeAst): Text {
    if (is<BasicType>(type)) return { text: "x => `${x}`", types: [] };
    if (is<ListType>(type)) return { text: `<E>(x) => { let all = "["; for (const e of x) all += print<E>(e) + ","; return all + "]"; }`, types: [type.element] };
    let parts: string[] = [];
    if (is<RecordType>(type)) for (const field of type.fields) parts.push(`"${field.name}=" + print(x.${field.name}) + ";"`);
    if (is<ClassType>(type)) for (const field of type.fields) parts.push(`"${field.name}=" + print(x.${field.name}) + ";"`);
    if (parts.len() === 0) throw new Error("this type cannot be printed");
    return { text: `x => "{" + ${parts.join(" + ")} + "}"`, types: [] };
}
function print<T>(value: T): string { return code<(x: T) => string>(printer(ast<T>()))(value); }
class Left { n: int32; right: Right[]; constructor(n: int32, right: owned<Right[]>) { this.n = n; this.right = move(right); } }
class Right { s: string; left: Left[]; constructor(s: string, left: owned<Left[]>) { this.s = s; this.left = move(left); } }
export function run(): string { return print<Left>(new Left(1, [new Right("r", [new Left(2, [])])])); }