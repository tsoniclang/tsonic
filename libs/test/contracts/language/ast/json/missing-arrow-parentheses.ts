import { FunctionAst, ListType, TypeAst, TypeReference } from "common:ast";
function malformed(t: TypeAst): { text: string, types: TypeReference[] } {
    if (!is<ListType>(t)) throw new Error("expected list");
    return { text: "<J0>x => 1", types: [t.element] };
}
export function run(): int32 {
    const f = code<(x:int32)=>int32>(malformed(ast<int32[]>()));
    return f(0);
}