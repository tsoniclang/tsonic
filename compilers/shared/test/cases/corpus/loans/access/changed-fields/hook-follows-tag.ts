import { record, notes } from "./boundary";

class Tag {
    n: int32;
    constructor(n: int32) {
        this.n = n;
    }
    @drop end(this: mut<Tag>): void {
        record(this.n);
    }
}

class Holder {
    slot: mut<int32>;
    tag: Tag;
    constructor(slot: mut<int32>, tag: owned<Tag>) {
        this.slot = slot;
        this.tag = move(tag);
    }
}

export function run(index: uint32): int32[] {
    let row: int32[3] = [10, 20, 30];
    let observed: int32 = 0;
    let value: int32 = 0;
    {
        let holder = new Holder(row[index], new Tag(7));
        observed = row[0];
        value = holder.tag.n;
        record(value + observed);
    }
    return notes();
}
