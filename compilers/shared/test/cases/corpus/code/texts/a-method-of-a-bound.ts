import { FunctionAst, TypeAst, TypeReference } from "foreign";
interface Show { show(): string; }
class Cat implements Show { show(): string { return "cat"; } }
function call<T extends Show>(x: T): string { return code<(x: T) => string>({ text: "x => x.show()", types: [] })(x); }
export function run(): string { return call(new Cat()); }