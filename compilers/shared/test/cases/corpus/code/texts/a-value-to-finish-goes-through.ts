import { FunctionAst, TypeAst, TypeReference } from "foreign";
function same<T>(x: owned<T>): T { return code<(x: owned<T>) => T>({ text: "x => move(x)", types: [] })(move(x)); }
export function run(): int32 { return same<int32>(4); }