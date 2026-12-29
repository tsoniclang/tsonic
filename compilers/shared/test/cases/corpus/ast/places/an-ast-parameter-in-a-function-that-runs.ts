import { FunctionAst, TypeAst, TypeReference } from "foreign";
function names(f: FunctionAst): uint32 { return f.inputs.len(); }
function one(test: ast<(x: int32) => boolean>): uint32 { return names(test); }
function two(test: ast<(x: int32) => boolean>): uint32 { return comptime(names(test)); }
function three(test: ast<(x: int32) => boolean>): uint32 {
    const count = comptime(test.inputs.len());
    return count + test.inputs.len();
}
function four(test: ast<(x: int32) => boolean>): uint32 {
    const inside = (): uint32 => test.inputs.len();
    return inside();
}