import { ClassType, ConstructorAst, FunctionAst, TypeAst, TypeReference } from "common:ast";
class Two<T> { a: int32[]; b: T[]; constructor(b: owned<T[]>, a: owned<int32[]>) { this.a = move(a); this.b = move(b); } }
class Wrong<T> { a: int32[]; b: T[]; constructor(a: owned<T[]>, b: owned<int32[]>) { this.a = move(b); this.b = move(a); } }
function built(type: TypeAst): boolean {
    if (!is<ClassType>(type)) return false;
    const construction: borrow<ConstructorAst | null> = type.construction;
    return construction !== null;
}
const answers: boolean[] = comptime([built(ast<Two<string>>()), built(ast<Wrong<string>>()), built(ast<Wrong<int32>>())]);
export function run(): string { return `${answers[0]} ${answers[1]} ${answers[2]}`; }