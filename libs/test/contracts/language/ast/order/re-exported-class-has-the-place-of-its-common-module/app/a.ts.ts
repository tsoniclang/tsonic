import { BasicType, ClassType, FunctionAst, ListType, TypeAst, TypeReference, UnionType } from "common:ast";
import { Key as Direct } from "./b.ts";
import { Key as One } from "./d.ts";
import { Key as Two } from "./d.a.ts";
import { Key as Three } from "./d.m.ts";
function same(value: owned<Direct>): One { return move(value); }
function first(type: TypeAst): string {
    if (!is<UnionType>(type)) throw new Error("another kind");
    let all = "";
    for (const member of type.members) {
        const inner = ast(member);
        if (!is<ClassType>(inner)) throw new Error("no class");
        all += inner.fields[0].name;
        const values = ast(inner.fields[0].type);
        if (is<ListType>(values)) {
            const element = ast(values.element);
            if (is<BasicType>(element)) all += " " + element.name;
        }
        all += ";";
    }
    return all;
}
const shown: string = comptime(first(ast<Direct | Two | Three>()));
export function run(): string { return shown; }