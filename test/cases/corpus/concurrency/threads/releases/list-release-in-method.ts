import { record, notes } from "./boundary";
class Item {
    id: int32;
    constructor(id: int32) { this.id = id; }
    @drop end(this: mut<Item>): void { record(this.id); }
}

function check<T extends Send>(value: T): void {}
class Work {
    clear(): void {
        let rows: Item[] = [new Item(4)];
        rows.clear();
        record(5);
    }
}
export function run(): int32[] {
    const work = new Work();
    check(work);
    work.clear();
    return notes();
}
