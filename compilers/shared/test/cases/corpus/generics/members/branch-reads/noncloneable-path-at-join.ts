import { Clone } from "lang:capabilities";
import { has } from "lang:comptime";
class Token {}
function twice<U extends Clone>(x: U): U { return x.clone(); }
function use<T>(x: T, flag: boolean): int32 {
    if (flag) {
        if (!has<Clone>(x)) return 0;
    } else {
        if (!is<Token>(x)) return 0;
    }
    const y: T = twice(x);
    return 1;
}
export function run(): int32 { return use<int32 | Token>(new Token(), false); }
