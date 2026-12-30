import { condition } from "lang:comptime";

interface Tag {
    tag(): int32;
}
class Item implements Tag {
    tag(): int32 {
        return 7;
    }
}
function accept<P extends condition, T extends P>(): int32 {
    return 1;
}
function forward<P extends condition, T extends P>(): int32 {
    return accept<P, T>();
}
export function run(): int32 {
    return forward<Tag, Item>();
}
