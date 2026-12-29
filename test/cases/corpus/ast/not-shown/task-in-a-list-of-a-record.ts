import { FunctionAst, TypeAst, TypeReference } from "foreign";
class Job { run: Task<int32>; constructor(run: owned<Task<int32>>) { this.run = move(run); } }
function count(type: TypeAst): uint32 { return 1; }
export function run(): uint32 { return comptime(count(ast<{ jobs: Job[] }>())); }