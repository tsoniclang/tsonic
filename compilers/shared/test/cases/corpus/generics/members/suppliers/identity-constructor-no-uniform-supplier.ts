import { typefn } from "lang:comptime";

interface Tag {
    tag(this: void): int32;
}

type TaggedId<X extends Tag> = X;

function ask<F extends typefn<[X: Tag], Tag>>(): int32 {
    return F.tag();
}

export function run(): int32 {
    return ask<TaggedId>();
}
