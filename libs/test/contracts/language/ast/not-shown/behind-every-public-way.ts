import { FunctionAst, TypeAst, TypeReference } from "common:ast";
import { Atomic } from "common:atomic";
import { Map } from "common:collections";
class Box<T> { inside: T[]; constructor() { this.inside = []; } }
function count(type: TypeAst): uint32 { return 1; }
const a = comptime(count(ast<Atomic<int32>[]>()));
const b = comptime(count(ast<Atomic<int32>[2]>()));
const c = comptime(count(ast<Map<string, Atomic<int32>>>()));
const d = comptime(count(ast<{ a: Atomic<int32> }>()));
const e = comptime(count(ast<string | Atomic<int32>>()));
const f = comptime(count(ast<Box<Atomic<int32>>>()));
export function run(): uint32 { return a; }