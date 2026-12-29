import { FunctionAst, TypeAst, TypeReference } from "common:ast";
class Key<T> { n: int32; constructor(n: int32) { this.n = n; } }
type Read = (x: int32[]) => void;
type Take = (x: owned<int32[]>) => void;
function count(type: TypeAst): uint32 { return 1; }
export function run(): uint32 { return comptime(count(ast<Key<Read> | Key<Take>>())); }