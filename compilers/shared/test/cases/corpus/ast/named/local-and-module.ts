import { FunctionAst, TypeAst, TypeReference } from "foreign";
type User = { age: int32 };
const adult: ast<(u: User) => boolean> = u => u.age >= 18;
function count<T>(q: ast<(u: T) => boolean>): uint32 { return comptime(q.inputs.len()); }
export function run(): uint32 {
    const local: ast<(u: User) => boolean> = (x => x.age < 18);
    return count(adult) + count<User>(local) + comptime(local.inputs.len()) + comptime(adult.inputs.len());
}
