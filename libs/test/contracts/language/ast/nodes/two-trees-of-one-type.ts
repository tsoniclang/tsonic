import { ClassType, ConstructorAst, FunctionAst, TypeAst, TypeReference } from "common:ast";
class User { name: string; age: int32; constructor(name: string) { this.name = name; this.age = 0; } }
function first(): TypeAst {
    const ends = ast<User>();
    const stays = ast<User>();
    if (is<ClassType>(ends)) return move(stays);
    throw new Error("no class");
}
function both(type: TypeAst): string {
    if (!is<ClassType>(type)) return "";
    const construction: borrow<ConstructorAst | null> = type.construction;
    if (construction === null) return "";
    return type.fields[1].name + construction.missing[0].name + `${type.fields[1].type.same(construction.missing[0].type)}`;
}
const answer: string = comptime(both(first()));
export function run(): string { return answer; }