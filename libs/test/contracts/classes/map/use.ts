import { Map } from "common:collections";
import { Rc } from "common:rc";
import { Cell } from "common:cell";
import { drop } from "lang:classes";

function bump(n: mut<uint32>): uint32 {
    n += 1;
    return n;
}

class Item {
    private readonly log: Rc<Cell<uint32>>;
    private readonly id: uint32;
    constructor(log: Rc<Cell<uint32>>, id: uint32) {
        this.log = log.clone();
        this.id = id;
    }
    @drop retire(this: mut<Item>): void {
        this.log.value.set(this.log.value.get() * 10 + this.id);
        if (this.id === 3) {
            throw new Error("third");
        }
        if (this.id === 1) {
            throw new Error("first");
        }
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
    try {
        values.clear();
    } catch (e) {
        if (e.message === "first" && log.value.get() === 2431 && values.len() === 0) {
            return;
        }
    }
    throw new Error("Cleanup after failure");
}
class Broken {
    private readonly trace: Rc<Cell<string>>;
    private readonly id: int32;

    constructor(trace: Rc<Cell<string>>, id: int32) {
        this.trace = trace.clone();
        this.id = id;
    }

    @drop retire(this: mut<Broken>): void {
        this.trace.value.set(this.trace.value.get() + `${this.id},`);
        throw new Error("End");
    }
}

function failedReplacement(): void {
    const trace = new Rc<Cell<string>>(new Cell<string>(""));
    let table = new Map<int32, Broken>();
    table.set(1, new Broken(trace, 10));
    table.set(2, new Broken(trace, 20));
    try {
        table.set(1, new Broken(trace, 11));
    } catch {
        trace.value.set(trace.value.get() + "-1,");
    }
    try {
        table.clear();
    } catch {
        trace.value.set(trace.value.get() + "-2,");
    }
    try {
        table.clear();
    } catch {
        trace.value.set(trace.value.get() + "-3,");
    }
    trace.value.set(trace.value.get() + "99");
    if (trace.value.get() !== "10,-1,20,11,-2,99") {
        throw new Error("Replacement cleanup");
    }
}

function gaps(): void {
    let table = new Map<int32, int32>();
    table.set(0, 0);
    table.set(1, 42);
    table.set(2, 0);
    table.set(3, 7);
    table.set(4, 0);
    table.remove(0);
    table.remove(2);
    table.remove(4);
    let trace = "";
    for (const pair of table) {
        trace += `${pair.key}=${pair.value},`;
    }
    if (trace !== "1=42,3=7,") {
        throw new Error("Cursor through removed entries");
    }
}

export function main(): void {
    failedReplacement();
    gaps();
    let m = new Map<string, uint32>();
    m.set("a", 1);
    m.set("b", 2);
    if (m.replace("a", 3) !== 1 || m.remove("a") !== 3) {
        throw new Error("Exchange");
    }
    m.reserve(20);
    m.set("a", 4);
    m["a"] += 1;
    let order = "";
    for (const item of m) {
        order += item.key;
    }
    if (order !== "ba" || m.get("a") !== 5 || m.containsKey("c")) {
        throw new Error("Order");
    }
    let calls: uint32 = 0;
    try {
        m["missing"] = bump(calls);
    } catch {
        if (calls !== 0) {
            throw new Error("Early RHS");
        }
    }
    if (m.len() !== 2 || calls !== 0) {
        throw new Error("Inserted missing key");
    }
    let nullable = new Map<boolean, uint32 | null>();
    nullable.set(false, null);
    if (nullable[false] !== null) {
        throw new Error("Presence");
    }
    m.clear();
    if (m.len() !== 0) {
        throw new Error("Clear");
    }
    ends();
}
