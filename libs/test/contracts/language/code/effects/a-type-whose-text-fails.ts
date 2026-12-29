import { BasicType, FunctionAst, TypeAst, TypeReference } from "common:ast";
function text(type: TypeAst): { text: string, types: TypeReference[] } {
    if (is<BasicType>(type) && type.name === "int32") return { text: "() => {}", types: [] };
    return { text: "() => { throw new Error('x'); }", types: [] };
}
class Box<T> { constructor() {} @drop end(this: mut<Box<T>>): void { code<() => void>(text(ast<T>()))(); } }
export function run(): int32 { const b = new Box<string>(); return 1; }