import { has } from "lang:comptime";

interface Tag {
    tag(): int32;
}

class Marker implements Tag {
    id: int32;
    constructor(id: int32) {
        this.id = id;
    }
    tag(): int32 {
        return this.id;
    }
}

function read<T>(value: T): int32 {
    if (has<Tag>(value)) {
        return value.tag();
    }
    return 0;
}

export function run(): int32 {
    return read<Marker>(new Marker(9));
}
