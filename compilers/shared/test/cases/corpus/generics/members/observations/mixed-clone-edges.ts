import { Clone } from "lang:capabilities";
import { has } from "lang:comptime";
class Token {}
function examine(x: int32 | string | Token): int32 {
    if (has<Clone>(x)) {
        const copy = x.clone();
        if (is<int32>(copy)) {
            return copy;
        }
        return 2;
    }
    return token(x);
}
function token(x: Token): int32 {
    return 3;
}
export function run(): int32 {
    return examine(1) + examine("a") + examine(new Token());
}
