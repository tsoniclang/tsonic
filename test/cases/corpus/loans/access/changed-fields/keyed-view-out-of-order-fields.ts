class Holder {
    slot: mut<int32>;
    slot_key: int32;
    slot_key1: int32;
    constructor(slot: mut<int32>, label1: int32, label2: int32) {
        this.slot_key = label1;
        this.slot = slot;
        this.slot_key1 = label2;
    }
    add(this: mut<Holder>, n: int32): void { this.slot += n; }
}

export function run(index: uint32): string {
    let row: int32[3] = [10, 20, 30];
    let holder = new Holder(row[index], 7, 9);
    holder.add(5);
    return `${row[0]},${row[1]},${row[2]}:${holder.slot_key},${holder.slot_key1}`;
}