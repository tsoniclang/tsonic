import { ClassType, ConstructorAst, FunctionAst, TypeAst, TypeReference } from "common:ast";
class Most { a: int32; b: string; constructor(a: int32) { this.a = a; this.b = ""; } constructor(b: string, a: int32) { this.a = a; this.b = b; } constructor() { this.a = 0; this.b = ""; } }
class Turned { a: int32; b: string; constructor() { this.a = 0; this.b = ""; } constructor(b: string, a: int32) { this.a = a; this.b = b; } constructor(a: int32) { this.a = a; this.b = ""; } }
class Tie { a: int32; b: string; constructor(a: int32) { this.a = a; this.b = ""; } constructor(b: string) { this.a = 0; this.b = b; } }
class Under { a: int32; b: string; constructor(a: int32) { this.a = a; this.b = ""; } constructor(b: string) { this.a = 0; this.b = b; } constructor(a: int32, b: string) { this.a = a; this.b = b; } }
class Hides { a: int32; b: string; constructor(a: int32) { this.a = a; this.b = ""; } private constructor(a: int32, b: string) { this.a = a; this.b = b; } }
class Other { a: int32; constructor(text: string) { this.a = 1; } constructor(a: int32) { this.a = a; } }
class Closed { a: int32; private constructor(a: int32) { this.a = a; } private constructor() { this.a = 1; } }
function show(type: TypeAst): string {
    if (!is<ClassType>(type)) return "?";
    const construction: borrow<ConstructorAst | null> = type.construction;
    if (construction === null) return "no;";
    let all = "";
    for (const input of construction.inputs) all += input.name + ",";
    for (const field of construction.missing) all += "-" + field.name;
    return all + ";";
}
const one: string = comptime(show(ast<Most>()) + show(ast<Turned>()) + show(ast<Tie>()) + show(ast<Under>()) + show(ast<Hides>()) + show(ast<Other>()) + show(ast<Closed>()));
export function run(): string { return one; }