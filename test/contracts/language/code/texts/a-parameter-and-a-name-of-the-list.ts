import { FunctionAst, ListType, TypeAst, TypeReference } from "common:ast";
class Box<U> { value: U; constructor(value: owned<U>) { this.value = move(value); } }
class Two<U extends Clone> { a: U; b: uint32; constructor(a: owned<U>) { this.a = move(a); this.b = 4; } }
class One { n: int32; constructor(n: int32) { this.n = n; } }
function element(type: TypeAst): TypeReference {
    if (is<ListType>(type)) return type.element;
    throw new Error("no list");
}
function make<T>(x: int32): T { return code<(x: int32) => T>({ text: "x => new T(x)", types: [] })(x); }
export function run(): string {
    const two = code<(x: int32) => Two<int32>>({ text: "<A>(x) => new A(x)", types: [element(ast<Two<int32>[]>())] })(3);
    return `${make<One>(5).n} ${make<Box<int32>>(6).value} ${two.a} ${two.b}`;
}