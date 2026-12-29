import { FunctionAst, TypeAst, TypeReference } from "foreign";
type Text = { text: string, types: TypeReference[] };
function inner(type: TypeAst): Text { throw new Error("cannot be printed"); }
function text(type: TypeAst): Text { return inner(type); }
function print<T>(x: T): string { return code<(x: T) => string>(text(ast<T>()))(x); }
export function run(): string { return print<string>("a"); }