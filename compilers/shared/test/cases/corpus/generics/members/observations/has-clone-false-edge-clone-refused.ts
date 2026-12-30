import { Clone } from "lang:capabilities";
import { has } from "lang:comptime";

function bad<T>(observed: T): boolean {
    if (has<Clone>(observed)) {
        return true;
    }
    clone(observed);
    return false;
}

export function run(): int32 {
    return 0;
}
