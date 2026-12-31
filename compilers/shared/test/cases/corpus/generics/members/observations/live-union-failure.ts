import { Clone } from "lang:capabilities";
import { has } from "lang:comptime";
class Token {}
function twice<U extends Clone>(v: U, fail: boolean): U {
    if (fail) {
        throw new Error("clone failed");
    }
    return v.clone();
}
function use<T>(x: T): int32 {
    if (has<Clone>(x)) {
        const y: T = twice(x, true);
        if (is<int32>(y)) {
            return 3;
        }
        return 1;
    }
    return 2;
}
export function run(): int32 {
    try {
        return use<int32 | Token>(3);
    } catch (error) {
        if (error.message === "clone failed") {
            return 7;
        }
        return 9;
    }
}
