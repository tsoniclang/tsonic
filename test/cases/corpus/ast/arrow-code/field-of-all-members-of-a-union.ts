import { FunctionAst, TypeAst, TypeReference } from "foreign";
type A = { a: int32, b: int32 };
type B = { a: int32, c: int32 };
class C { member: A | B; constructor(member: owned<A | B>) { this.member = move(member); } }
function where<T>(test: ast<(item: T) => boolean>): void {}
export function run(): void {
    where<A | B>(x => x.a > 1);
    where<C>(x => x.member.a > 1);
    where<A | null>(x => x !== null && x.a > 1);
}