import { FunctionAst, TypeAst, TypeReference } from "common:ast";
import { add } from "common:checked";
import { isEmpty } from "common:text";
class User {
    age: int32; private secret: int32; name: string; tags: string[]; back: int32 | string;
    constructor() { this.age = 1; this.secret = 2; this.name = ""; this.tags = []; this.back = 1; }
    find(): void { where<User>(u => u.secret > 1); }
}
function where<T>(test: ast<(item: T) => boolean>): void {}
function good(u: User): boolean { return true; }
export function run(): void {
    where<User>(u => good(u));
    where<User>(u => (u.age & 1) === 0);
    where<User>(u => (u.age << 1) === 0);
    where<User>(u => u.age > 1 ? true : false);
    where<User>(u => `${u.age}` === "1");
    where<User>(u => u.tags[0] === "a");
    where<User>(u => u.tags.len() > 1);
    where<User>(u => u.name.isEmpty());
    where<User>(({ age }) => age > 1);
    where<User>(u => is<User>(u));
    where<User>(u => is<string>(u.back));
    where<User>(u => add(u.age, 1) > 2);
    where<User>(u => comptime(1 + 1) > 1);
    where<User>(u => new User().age > 1);
    where<User>(u => u.name === "a" + "b".trim());
}