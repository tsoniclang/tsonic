import { FunctionAst, TypeAst, TypeReference, UnionType } from "common:ast";
function inspect(t: TypeAst): uint32 { return is<UnionType>(t) ? t.members.len() : 0; }
const answer = comptime(inspect(ast<int32 | string>()));
export function run(): uint32 { return answer; }