import { Clone } from "lang:capabilities";
import { has } from "lang:comptime";
class Token {}
function twice<U extends Clone>(x: U): U { return x.clone(); }
function use<T>(x: T, flag: boolean): int32 {
    if (flag) {
        if (!is<int32>(x)) return 0;
    } else {
        if (!has<Clone>(x)) return 0;
    }
    const y: T = twice(x);
    return 1;
}
export function run(): int32 {
    const a: int32 = use<int32 | Token>(1, true);
    const b: int32 = use<int32 | Token>(1, false);
    const c: int32 = use<int32 | Token>(new Token(), true);
    const d: int32 = use<int32 | Token>(new Token(), false);
    return a * 1000 + b * 100 + c * 10 + d;
}
