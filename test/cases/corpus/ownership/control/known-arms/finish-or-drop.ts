import { record, notes } from "./boundary";
class Tx {
    @finish close(this: owned<Tx>): void { record(1); }
}
class Item {
    id: int32;
    constructor(id: int32) { this.id = id; }
    @drop end(this: mut<Item>): void { record(this.id); }
}

function end(x: owned<Tx | Item>): void {
    if (is<Tx>(x)) move(x).close();
}
export function run(first: boolean): int32[] {
    end(first ? new Tx() : new Item(2));
    record(3);
    return notes();
}
