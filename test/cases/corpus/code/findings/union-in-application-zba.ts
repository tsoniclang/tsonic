import { FunctionAst, TypeAst, TypeReference } from "foreign";
class Z {} class B {} class A {}
function text<A>(): string { return code<() => string>({ text: "() => nope", types: [] })(); }
export function run(): string { return text<Z | B | A | null>(); }