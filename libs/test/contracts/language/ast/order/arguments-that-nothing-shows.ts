import { ArrayType, BasicType, ClassType, FunctionAst, ListType, RecordType, TypeAst, TypeReference, UnionType } from "common:ast";
class Key<T> { n: T[]; constructor() { this.n = []; } }
class Hidden<T> { private inside: Key<T>; n: int32; constructor() { this.inside = new Key<T>(); this.n = 1; } }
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
const shown: string = comptime(text(ast<Key<string> | Key<int32> | Key<boolean>>()));
const count: uint32 = comptime(members(ast<Hidden<string> | Hidden<int32>>()));
function members(type: TypeAst): uint32 { return is<UnionType>(type) ? type.members.len() : 0; }
export function run(): string { return shown + `${count}`; }