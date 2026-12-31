class Holder {
    slot: mut<int32>;
    tag: int32;
    constructor(slot: mut<int32>, tag: int32) {
        this.slot = slot;
        this.tag = tag;
    }
    @drop end(this: mut<Holder>): void {
        this.tag += 1;
    }
}

export function run(index: uint32): int32 {
    let row: int32[3] = [10, 20, 30];
    let holder = new Holder(row[index], 7);
    let observed: int32 = row[0];
    return holder.tag + observed;
}
