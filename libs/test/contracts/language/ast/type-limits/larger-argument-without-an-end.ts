import { FunctionAst, TypeAst, TypeReference } from "common:ast";
class Grow<T> { next: Grow<T[]>[]; constructor() { this.next = []; } }
function count(type: TypeAst): uint32 { return 1; }
export function run(): uint32 { return comptime(count(ast<Grow<int32>>())); }