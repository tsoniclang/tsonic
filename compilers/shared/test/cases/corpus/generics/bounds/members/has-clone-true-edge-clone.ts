import { Clone } from "lang:capabilities";
import { has } from "lang:comptime";

function duplicate<T>(observed: T): int32 {
    if (has<Clone>(observed)) {
        clone(observed);
        return 1;
    }
    return 0;
}

export function run(): int32 {
    return duplicate(9);
}
