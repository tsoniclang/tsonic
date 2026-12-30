import { Clone, Add } from "lang:capabilities";
import { has } from "lang:comptime";
class Token {}
function twice<U extends Clone>(v: U): U { return v.clone(); }
function selected<T>(x: T): T {
    if (has<Clone>(x)) {
        if (has<Add>(x)) {
            const y: T = twice(x);
            return move(y);
        } else {
            const y: T = twice(x);
            return move(y);
        }
    }
    throw new Error("not cloneable");
}
function score(x: int32 | boolean | Token): int32 {
    if (is<int32>(x)) {
        return x * 4 + 1;
    }
    if (is<boolean>(x)) {
        return x ? 9 : 4;
    }
    return 0;
}
export function run(): int32 {
    const numberPart = score(selected<int32 | boolean | Token>(3));
    const boolPart = score(selected<int32 | boolean | Token>(true));
    return numberPart + boolPart * 10;
}
