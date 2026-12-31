// Generated body 684
import { record, notes } from "./boundary";

class Item {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<Item>): void { record(this.n); }
}

class P { n: int32; constructor(n: int32) { this.n = n; } }
function pass<T>(x: owned<T>): T { return move(x); }
function some(c: boolean): Item | P | null { if (c) return new Item(2); return null; }
function use<T>(c: boolean): void {
    let a: T | Item | P | null = new Item(1);
    let b: T | Item | P | null = some(c);
    switch (b) {
        case is<P>: case null: return;
        default: { try { a = pass<T | Item | P | null>(move(b)); } catch {} finally {} }
    }
}
export function run(): int32[] {
    use<int32>(true);
    return notes();
}
