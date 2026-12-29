import { record, notes } from "./boundary";
class Item {
    id: int32;
    constructor(id: int32) { this.id = id; }
    @drop end(this: mut<Item>): void { record(this.id); }
}

function make(x: owned<Item>): () => int32 { return move((): int32 => x.id); }
function replaceInput(f: owned<() => int32>): void {
    f = make(new Item(7));
    record(f() + 1);
}
export function run(): int32[] {
    replaceInput(make(new Item(2)));
    return notes();
}
