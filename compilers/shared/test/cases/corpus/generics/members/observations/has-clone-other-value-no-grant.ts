import { Clone } from "lang:capabilities";
import { has } from "lang:comptime";

function bad<T>(observed: T, other: T): boolean {
    if (has<Clone>(observed)) {
        clone(other);
        return true;
    }
    return false;
}

export function run(): int32 {
    return 0;
}
