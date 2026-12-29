import { FunctionAst, TypeAst, TypeReference } from "foreign";
class B {} class A {} class Z {}
function text<A>(): string { return code<() => string>({ text: "() => nope", types: [] })(); }
export function run(): string { return text<B | A | Z | null>(); }