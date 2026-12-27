function inspect(t: TypeAst): uint32 { return is<UnionType>(t) ? t.members.count : 0; }
const answer = comptime(inspect(ast<int32 | string>()));
export function run(): uint32 { return answer; }