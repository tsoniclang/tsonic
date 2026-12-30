import { Clone } from "lang:capabilities";
import { has } from "lang:comptime";
class Token {}
function twice<U extends Clone>(x: U): U { return x.clone(); }
function use<T>(x: T, y: T, flag: boolean): int32 {
    if (flag) {
        if (!has<Clone>(x)) return 0;
    } else {
        if (!is<int32>(x)) return 0;
    }
    const z: T = twice(y);
    return 1;
}
export function run(): int32 { return use<int32 | Token>(1, 1, true); }
