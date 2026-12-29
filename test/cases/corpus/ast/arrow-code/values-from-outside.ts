import { FunctionAst, TypeAst, TypeReference } from "foreign";
class User { age: int32; constructor(age: int32) { this.age = age; } }
const limit: int32 = 18;
function where<T>(test: ast<(item: T) => boolean>): void {}
class Box {
    low: int32;
    constructor() { this.low = 1; }
    find(least: int32): void {
        const local: int32 = 3;
        let count: int32 = 4;
        where<User>(u => u.age > least);
        where<User>(u => u.age > this.low);
        where<User>(u => u.age > local || u.age < count);
        where<User>(u => u.age > limit);
    }
}