import { FunctionAst, TypeAst, TypeReference } from "foreign";
const adult: ast<(v: int32) => boolean> = v => v >= 18;
function size<T>(test: ast<(x: T) => boolean>, n: int32): uint32 {
    if (n > 0) return size<T>(test, n - 1);
    return comptime(test.inputs.len());
}
class Query {
    apply(q: ast<(u: int32) => boolean>): uint32 { return size(q, 2); }
}
export function run(): uint32 {
    const query = new Query();
    return query.apply(adult) + size<int32>(x => x >= 18, 1);
}
