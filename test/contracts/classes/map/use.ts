import { Map } from "common:collections";
import { Rc } from "common:rc";
import { Cell } from "common:cell";
import { drop } from "lang:classes";
import { message } from "common:failure";

function bump(n: mut<uint32>): uint32 { n += 1; return n; }

class Item {
    private readonly log: Rc<Cell<uint32>>;
    private readonly id: uint32;
    constructor(log: Rc<Cell<uint32>>, id: uint32) { this.log = log.clone(); this.id = id; }
    @drop retire(this: mut<Item>): void {
        this.log.value.set(this.log.value.get() * 10 + this.id);
        if (this.id === 3) throw new Error("third");
        if (this.id === 1) throw new Error("first");
    }
}

function ends(): void {
    const log = new Rc<Cell<uint32>>(new Cell<uint32>(0));
    let values = new Map<uint32, Item>();
    values.set(1, new Item(log, 1));
    values.set(2, new Item(log, 2));
    values.set(3, new Item(log, 3));
    values.remove(2);
    values.reserve(30);
    values.set(2, new Item(log, 4));
    try { values.clear(); }
    catch (e) {
        if (e.message() === "first" && log.value.get() === 2431 && values.len() === 0) return;
    }
    throw new Error("Cleanup after failure");
}
export function main(): void {
    let m = new Map<string, uint32>();
    m.set("a", 1);
    m.set("b", 2);
    if (m.replace("a", 3) !== 1 || m.remove("a") !== 3) throw new Error("Exchange");
    m.reserve(20);
    m.set("a", 4);
    m["a"] += 1;
    let order = "";
    for (const item of m) order += item.key;
    if (order !== "ba" || m.get("a") !== 5 || m.containsKey("c")) throw new Error("Order");
    let calls: uint32 = 0;
    try { m["missing"] = bump(calls); }
    catch { if (calls !== 0) throw new Error("Early RHS"); }
    if (m.len() !== 2 || calls !== 0) throw new Error("Inserted missing key");
    let nullable = new Map<boolean, uint32 | null>();
    nullable.set(false, null);
    if (nullable[false] !== null) throw new Error("Presence");
    m.clear();
    if (m.len() !== 0) throw new Error("Clear");
    ends();
}
