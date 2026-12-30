import { Clone } from "lang:capabilities";
import { has } from "lang:comptime";

function take<U extends Clone>(x: U): int32 {
    return 3;
}

function use<T>(x: T, y: T): int32 {
    if (has<Clone>(x)) {
        return take(x) + 1;
    }
    return 0;
}

export function run(): int32 {
    return use<int32>(4, 5) + 1;
}
