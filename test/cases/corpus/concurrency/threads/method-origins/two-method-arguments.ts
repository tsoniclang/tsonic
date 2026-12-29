import { record, notes } from "./boundary";
class Item {
    id: int32;
    constructor(id: int32) { this.id = id; }
    @drop end(this: mut<Item>): void { record(this.id); }
}

function check<T extends Send>(value: T): void {}
class Work { visit(a: owned<Item>, b: owned<Item>): void { record(a.id + b.id); } }
export function run(): int32[] {
    const work = new Work();
    check(work);
    work.visit(new Item(1), new Item(2));
    return notes();
}
