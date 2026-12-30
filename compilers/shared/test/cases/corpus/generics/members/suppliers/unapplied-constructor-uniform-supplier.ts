import { typefn } from "lang:comptime";

interface Tag {
    tag(this: void): int32;
}

class Box<T> implements Tag {
    static tag(): int32 {
        return 5;
    }
}

function ask<F extends typefn<1, Tag>>(): int32 {
    return F.tag();
}

export function run(): int32 {
    return ask<Box>();
}
