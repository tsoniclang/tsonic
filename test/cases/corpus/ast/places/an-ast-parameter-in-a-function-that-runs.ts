function names(f: FunctionAst): uint32 { return f.inputs.count; }
function one(test: ast<(x: int32) => boolean>): uint32 { return names(test); }
function two(test: ast<(x: int32) => boolean>): uint32 { return comptime(names(test)); }
function three(test: ast<(x: int32) => boolean>): uint32 {
    const count = comptime(test.inputs.count);
    return count + test.inputs.count;
}
function four(test: ast<(x: int32) => boolean>): uint32 {
    const inside = (): uint32 => test.inputs.count;
    return inside();
}