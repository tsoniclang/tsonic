class Holder {
    slot: mut<int32>;
    tag: int32;
    constructor(slot: mut<int32>, tag: int32) {
        this.slot = slot;
        this.tag = tag;
    }
    add(this: mut<Holder>, n: int32): void { this.slot += n; }
}

export function run(index: uint32, branch: int32): int32 {
    let row: int32[3] = [10, 20, 30];
    let holder = new Holder(row[index], 7);
    holder.add(1);
    let total: int32 = 0;
    while (branch > total) {
        total += row[0];
    }
    return holder.tag + total;
}
