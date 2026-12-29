import { FunctionAst, TypeAst, TypeReference } from "foreign";
function accept<T extends Send>(value: T): void {}
class Reader { constructor() {} count(f: ast<(n: int32) => int32>): uint32 { return comptime(f.inputs.len()); } }
export function run(): uint32 { const item = new Reader(); accept(item); return item.count(n => n + 1); }