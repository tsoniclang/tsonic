import { FunctionAst, TypeAst, TypeReference } from "foreign";
class User { age: int32; constructor(age: int32) { this.age = age; } }
function where<T>(test: ast<(item: T) => boolean>): void {}
function adult(u: User): boolean { return u.age > 18; }
export function run(): void {
    const f = (u: User): boolean => u.age > 18;
    where<User>(adult);
    where<User>(f);
    where<User>(move((u) => u.age > 18));
    where<User>((u) => { return u.age > 18; });
}