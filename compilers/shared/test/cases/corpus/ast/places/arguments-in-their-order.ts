import { FunctionAst, TypeAst, TypeReference } from "foreign";
class Marks { list: string; constructor() { this.list = ""; } }
function mark(all: mut<Marks>, n: int32): int32 { all.list += `${n}`; return n; }
function count(test: FunctionAst): uint32 { return test.inputs.len(); }
function w(before: int32, test: ast<(x: int32) => boolean>, after: int32): uint32 { return comptime(count(test)) + uint32(before + after); }
export function run(): string {
    let all = new Marks();
    const first = mark(all, 1);
    const n = w(mark(all, 2), x => x > 0, mark(all, 3));
    return all.list + ` ${n}`;
}