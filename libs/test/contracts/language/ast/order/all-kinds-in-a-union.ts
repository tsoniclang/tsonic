import { ArrayType, BasicType, ClassType, FunctionAst, ListType, RecordType, TypeAst, TypeReference, UnionType } from "common:ast";
import { Map } from "common:collections";
class Key<T> { n: int32; constructor(n: int32) { this.n = n; } }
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
    if (!is<ClassType>(type)) return text(type);
    const map = ast<Map<string, int32>>();
    if (!is<ClassType>(map) || !type.sameDeclaration(map)) return `class with ${type.fields.len()}`;
    const key = type.arguments[0];
    const value = type.arguments[1];
    if (key === null || value === null) throw new Error("hidden map argument");
    return "map " + next(key) + " to " + next(value);
}
const shown: string = comptime(text(ast<string | (int32 | string)[] | Key<int32> | { b: int32 } | boolean | null | uint8[2] | uint8[] | float64 | { a: string } | { a: int32, b: string } | Map<string, int32> | uint8[1] | (int32 | null)[] | { a: int32 } | uint64 | float32 | int8 | uint8 | int16 | uint16 | int32 | uint32 | int64>()));
export function run(): string { return shown; }