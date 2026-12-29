import { record, notes } from "./boundary";
class Item {
    id: int32;
    constructor(id: int32) { this.id = id; }
    @drop end(this: mut<Item>): void { record(this.id); }
}

function fail(): int32 { throw new Error("n"); }
function build(): void { const x = { first: new Item(1), second: fail() }; }
function check<T extends Send>(value: T): void {}
class Work { run(): void { build(); } }
export function run(): int32[] {
    const work = new Work();
    check(work);
    try { work.run(); } catch { record(2); }
    return notes();
}
