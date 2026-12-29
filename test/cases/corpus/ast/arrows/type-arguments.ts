import { FunctionAst, TypeAst, TypeReference } from "foreign";
class User { age: int32; constructor(age: int32) { this.age = age; } }
function where<T>(test: ast<(item: T) => boolean>): void {}
function pick<T, V>(value: ast<(item: T) => V>): void {}
export function run(): void {
    where<User>((u: string) => true);
    where<User>((u, v) => true);
    where(u => true);
    pick<User>(u => u.age);
}