import { FunctionAst, TypeAst, TypeReference } from "foreign";
class Writer<A> { constructor() {} write<B>(x: B): string { return code<(x: B) => string>({ text: "x => nope", types: [] })(x); } }
export function print<A>(x: A): string { const writer = new Writer<A>(); return writer.write<A>(x); }