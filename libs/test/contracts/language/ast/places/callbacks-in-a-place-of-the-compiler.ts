import { ClassType, FunctionAst, TypeAst, TypeReference } from "common:ast";
class User { age: int32; constructor(age: int32) { this.age = age; } }
class Seen { last: TypeReference | null; constructor() { this.last = null; } }
function each(type: TypeAst, take: mut<(reference: TypeReference) => void>): void {
    if (is<ClassType>(type)) for (const field of type.fields) take(field.type);
}
function count(type: TypeAst): uint32 {
    let total: uint32 = 0;
    let seen = new Seen();
    each(type, (reference: TypeReference): void => { seen.last = reference; const own = ast<User>(); total += is<ClassType>(own) ? own.fields.len() : 0; });
    return seen.last === null ? 0 : total + 10;
}
export function run(): uint32 { return comptime(count(ast<User>())); }