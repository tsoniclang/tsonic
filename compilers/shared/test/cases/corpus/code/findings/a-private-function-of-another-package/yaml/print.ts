import { FunctionAst, TypeAst, TypeReference } from "foreign";
function helper<A>(x: A): string { return code<(x: A) => string>({ text: "x => nope", types: [] })(x); }
export function print<A>(x: A): string { return helper<A>(x); }