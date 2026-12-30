import { Clone } from "lang:capabilities";
import { has } from "lang:comptime";

class Token {}
function classify<T>(observed: T): int32 {
    if (has<Clone>(observed)) {
        return 1;
    }
    return 0;
}

export function run(): int32 {
    return classify(new Token());
}
