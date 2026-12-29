import { FunctionAst, TypeAst, TypeReference } from "foreign";
class A { n: int32; constructor() { this.n = 1; } }
function take(a: owned<A>): int32 { return a.n; }
export function run(): int32 { return code<(a: owned<A>) => int32>({ text: "a => take(move(a)) + take(move(a))", types: [] })(new A()); }