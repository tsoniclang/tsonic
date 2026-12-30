import { Clone } from "lang:capabilities";
import { has } from "lang:comptime";

function bad<T extends Clone>(observed: T): boolean {
    return has<Clone>(observed);
}

export function run(): int32 {
    return 0;
}
