import { Copy } from "lang:capabilities";
import { has } from "lang:comptime";

function check<T>(x: T, branch: int32 | string): int32 {
    if (is<int32>(branch)) {
        if (!has<Copy>(x)) return 0;
    } else {
        if (!has<Copy>(x)) return 0;
    }
    x.clone();
    return 1;
}
export function run(): int32 {
    return check(3, 1) + check(4, "other");
}
