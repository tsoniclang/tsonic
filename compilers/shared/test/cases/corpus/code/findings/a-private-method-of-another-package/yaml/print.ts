import { FunctionAst, TypeAst, TypeReference } from "foreign";
export class Printer<A> { constructor() {} private write<B>(x: B): string { return code<(x: B) => string>({ text: "x => nope", types: [] })(x); }
print(x: int32): string { return this.write<int32>(x); } }