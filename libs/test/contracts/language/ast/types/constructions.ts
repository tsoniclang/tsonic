import { ClassType, ConstructorAst, FunctionAst, TypeAst, TypeReference } from "common:ast";
class Plain { a: int32; constructor(a: int32) { this.a = a; } }
class Rest { a: int32; b: string; constructor(b: string) { this.a = 1; this.b = b; } }
class Closed { a: int32; private constructor(a: int32) { this.a = a; } }
class OtherName { a: int32; constructor(b: int32) { this.a = b; } }
class OtherType { a: int32; constructor(a: int64) { this.a = int32(a); } }
class Taken { a: int32[]; constructor(a: owned<int32[]>) { this.a = move(a); } }
class Changed { a: int32[]; constructor(a: mut<int32[]>) { a.push(1); this.a = [1]; } }
class Turned { a: int32; b: string; constructor(b: string, a: int32) { this.a = a; this.b = b; } }
class Nothing { constructor() {} }
class Bare { }
class Parts { x: int32; constructor({ x }: { x: int32 }) { this.x = x; } }
class More { x: int32; constructor(x: int32, y: int32) { this.x = x + y; } }
function show(type: TypeAst): string {
    if (!is<ClassType>(type)) return "?";
    const construction: borrow<ConstructorAst | null> = type.construction;
    if (construction === null) return "no;";
    let all = "";
    for (const input of construction.inputs) all += (input.owned ? "owned " : "") + input.name + ",";
    for (const field of construction.missing) all += "-" + field.name;
    return all + ";";
}
const one: string = comptime(show(ast<Plain>()) + show(ast<Rest>()) + show(ast<Closed>()) + show(ast<OtherName>()) + show(ast<OtherType>()) + show(ast<Taken>()));
const two: string = comptime(show(ast<Changed>()) + show(ast<Turned>()) + show(ast<Nothing>()) + show(ast<Bare>()) + show(ast<Parts>()) + show(ast<More>()));
export function run(): string { return one + two; }