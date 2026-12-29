import { ArrayType, BasicType, ClassType, FunctionAst, ListType, RecordType, TypeAst, TypeReference, UnionType } from "common:ast";
type All = { a: boolean, b: int8, c: uint8, d: int16, e: uint16, f: int32, g: uint32, h: int64, i: uint64, j: float32, k: float64, l: string };
function text(type: TypeAst): string {
    if (is<BasicType>(type)) return type.name;
    if (is<ListType>(type)) return "[" + next(type.element) + "]";
    if (is<ArrayType>(type)) return "[" + next(type.element) + ` * ${type.length}]`;
    let all = "";
    if (is<UnionType>(type)) { for (const member of type.members) all += next(member) + " | "; return "(" + all + (type.absent ? "null)" : ")"); }
    if (is<RecordType>(type)) { for (const field of type.fields) all += field.name + ": " + next(field.type) + ", "; return "{ " + all + "}"; }
    if (!is<ClassType>(type)) throw new Error("later");
    for (const field of type.fields) all += field.name + ": " + next(field.type) + ", ";
    return "class { " + all + "}";
}
function next(reference: TypeReference): string {
    const type = ast(reference);
    return is<ClassType>(type) ? `class with ${type.fields.len()}` : text(type);
}
const shown: string = comptime(text(ast<All>()));
export function run(): string { return shown; }