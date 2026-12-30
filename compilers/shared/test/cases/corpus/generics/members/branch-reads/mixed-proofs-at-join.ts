import { Clone } from "lang:capabilities";
import { has } from "lang:comptime";

class Token {}

function twice<U extends Clone>(x: U): U {
    return x.clone();
}

function use<T>(x: T, flag: boolean): int32 {
    if (flag) {
        if (!has<Clone>(x)) return 0;
    } else {
        if (!is<int32>(x)) return 0;
    }
    const y: T = twice(x);
    return 1;
}

export function run(): int32 {
    return use<int32 | Token>(1, true) * 10 + use<int32 | Token>(2, false) + use<int32 | Token>(3, true) + use<int32 | Token>(new Token(), false);
}
