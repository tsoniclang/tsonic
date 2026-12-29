import { ClassType, ConstructorAst, FunctionAst, TypeAst, TypeReference } from "common:ast";
class Bag { items: int32[]; constructor(...items: owned<int32[]>) { this.items = move(items); } }
class Box { items: int32[]; constructor(items: owned<int32[]>) { this.items = move(items); } }
function rest(type: TypeAst): boolean {
    if (!is<ClassType>(type)) return false;
    const construction: borrow<ConstructorAst | null> = type.construction;
    return construction !== null && construction.inputs[0].rest;
}
const both: boolean = comptime(rest(ast<Bag>()) && !rest(ast<Box>()));
export function run(): boolean { return both; }