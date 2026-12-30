import { FunctionAst, TypeAst, TypeReference } from "foreign";
function count<U>(q: ast<(v: U) => boolean>): uint32 { return comptime(q.inputs.len()); }
function local<T>(): uint32 {
    const all: ast<(x: T) => boolean> = x => true;
    return count(all) + comptime(all.inputs.len());
}
export function run(): uint32 { return local<string>() + local<int32>(); }
