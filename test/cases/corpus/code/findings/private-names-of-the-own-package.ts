import { FunctionAst, TypeAst, TypeReference } from "foreign";
class Hidden { constructor() {} }
function text<A>(): string { return code<() => string>({ text: "() => nope", types: [] })(); }
export function run(): string { return text<Hidden>(); }