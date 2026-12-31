import { record as note, notes } from "./boundary";
class Part {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<Part>): void { note(this.n); }
}
class Item {
    left: Part;
    right: Part;
    constructor(ready: boolean, bad: int32) {
        if (ready) this.left = new Part(1);
        if (bad === 1) throw new Error("early");
        this.left = new Part(2);
        this.right = new Part(3);
        this.tell();
        if (bad === 2) throw new Error("late");
    }
    tell(): void { note(this.left.n * 10 + this.right.n); }
    @drop end(this: mut<Item>): void { note(7); }
}
export function run(ready: boolean, bad: int32): int32[] {
    try { const item = new Item(ready, bad); }
    catch { note(9); }
    return notes();
}
