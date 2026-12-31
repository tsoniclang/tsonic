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

class Holder<T> {
    item: T;
    constructor(item: owned<T>) {
        this.item = move(item);
    }
}

function read<T>(holder: Holder<T>): int32 {
    if (has<Tag>(holder.item)) {
        return holder.item.tag();
    }
    return 0;
}

export function run(): int32 {
    const value = new Marker(5);
    const holder = new Holder<Marker>(move(value));
    return read<Marker>(holder);
}
