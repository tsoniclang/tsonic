import { FunctionAst, TypeAst, TypeReference } from "foreign";
class First { f: Task<string>; constructor(f: owned<Task<string>>) { this.f = move(f); } }
class Second { f: Task<int32>; constructor(f: owned<Task<int32>>) { this.f = move(f); } }
function count(type: TypeAst): uint32 { return 1; }
const one = comptime(count(ast<Second | First>()));
const two = comptime(count(ast<First | Second | null>()));
export function run(): uint32 { return one + two; }