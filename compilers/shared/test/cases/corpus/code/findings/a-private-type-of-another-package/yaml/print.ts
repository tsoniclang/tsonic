import { FunctionAst, TypeAst, TypeReference } from "foreign";
class Hidden { constructor() {} }
export class Shown { constructor() {} }
export function text<A, B>(): string { return code<() => string>({ text: "() => 1", types: [] })(); }
export function print(x: int32): string { return text<Hidden[], Shown>(); }