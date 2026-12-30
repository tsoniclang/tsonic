import { Clone } from "lang:capabilities";
import { has } from "lang:comptime";

interface Tag {
    tag(): int32;
}

class Label implements Clone, Tag {
    id: int32;
    constructor(id: int32) {
        this.id = id;
    }
    tag(): int32 {
        return this.id;
    }
}

function read<T>(value: T): int32 {
    if (has<Clone & Tag>(value)) {
        const other = value.clone();
        return value.tag();
    }
    return 0;
}

export function run(): int32 {
    return read<Label>(new Label(7));
}
