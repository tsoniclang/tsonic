import { FunctionAst, TypeAst, TypeReference } from "foreign";
class Box<T> { constructor() {} show(x: T): string { return code<(x: T) => string>({ text: "x => nope", types: [] })(x); } }
export function run(): string { const box = new Box<string>(); return box.show("a"); }