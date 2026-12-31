import { record, notes } from "./boundary";
class Item {
    id: int32;
    constructor(id: int32) { this.id = id; }
    @drop end(this: mut<Item>): void { record(this.id); }
}

function choose(leave: boolean, x: owned<Item>): Item | null {
    try {
        try { return move(x); } finally { if (leave) throw new Error("leave"); }
    } catch {
        return null;
    }
}
export function run(leave: boolean): int32[] {
    {
        const result = choose(leave, new Item(1));
        record(result === null ? 2 : 3);
    }
    return notes();
}