import { FunctionAst, ListType, TypeAst, TypeReference, UnionType } from "common:ast";
class Vec<N extends comptime<int32>> { n: int32; constructor() { this.n = N; } }
class Flag<B extends comptime<boolean>> { n: int32[]; constructor() { this.n = []; } }
function place<T>(union: TypeAst): string {
    const one = ast<T[]>();
    if (!is<UnionType>(union) || !is<ListType>(one)) return "?";
    for (let position: uint32 = 0; position < union.members.len(); position += 1) if (union.members[position].same(one.element)) return `${position}`;
    return "none";
}
const numbers: string = comptime(place<Vec<-2>>(ast<Vec<3> | Vec<-2> | Vec<0>>()) + place<Vec<0>>(ast<Vec<3> | Vec<-2> | Vec<0>>()) + place<Vec<3>>(ast<Vec<3> | Vec<-2> | Vec<0>>()));
const flags: string = comptime(place<Flag<true>>(ast<Flag<true> | Flag<false>>()));
export function run(): string { return numbers + flags; }