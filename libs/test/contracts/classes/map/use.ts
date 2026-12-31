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
    }
}

function ends(): void {
    const log = new Rc<Cell<uint32>>(new Cell<uint32>(0));
    try {
        let values = new Map<uint32, Item>();
        values.set(1, new Item(log, 1));
        values.set(2, new Item(log, 2));
        values.set(3, new Item(log, 3));
        values.remove(2);
        values.reserve(30);
        values.set(2, new Item(log, 4));
        throw new Error("Body");
    } catch (e) {
        if (e.message !== "Body" || log.value.get() !== 2431) {
            throw new Error("Cleanup after failure");
        }
    }
}

class Broken {
    private readonly trace: Rc<Cell<string>>;
    readonly id: int32;

    constructor(trace: Rc<Cell<string>>, id: int32) {
        this.trace = trace.clone();
        this.id = id;
    }

    @drop retire(this: mut<Broken>): void {
        this.trace.value.set(this.trace.value.get() + `${this.id},`);
    }
}

function prepare(trace: Rc<Cell<string>>, id: int32): Broken {
    if (id < 0) {
        throw new Error("Prepare");
    }
    return new Broken(trace, id);
}

function failedReplacement(): void {
    const trace = new Rc<Cell<string>>(new Cell<string>(""));
    let table = new Map<int32, Broken>();
    table.set(1, new Broken(trace, 10));
    table.set(2, new Broken(trace, 20));
    try {
        table.set(1, prepare(trace, -1));
    } catch (e) {
        if (e.message !== "Prepare" || table.len() !== 2 || table[1].id !== 10 || trace.value.get() !== "") {
            throw new Error("Replacement before preparation");
        }
        trace.value.set("-1,");
    }
    table.set(1, prepare(trace, 11));
    if (table[1].id !== 11 || trace.value.get() !== "-1,10,") {
        throw new Error("Old value retirement");
    }
    table.clear();
    trace.value.set(trace.value.get() + "-2,");
    table.clear();
    trace.value.set(trace.value.get() + "99");
    if (table.len() !== 0 || trace.value.get() !== "-1,10,20,11,-2,99") {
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
    const replaced = m.replace("a", 3);
    const removed = m.remove("a");
    if (replaced === null || replaced !== 1 || removed === null || removed !== 3) {
        throw new Error("Exchange");
    }
    m.reserve(20);
    m.set("a", 4);
    m["a"] += 1;
    let order = "";
    for (const item of m) {
        order += item.key;
    }
    const found = m.get("a");
    if (order !== "ba" || found === null || found !== 5 || m.containsKey("c")) {
        throw new Error("Order");
    }
    let calls: uint32 = 0;
    let failed = false;
    try {
        m["missing"] = bump(calls);
    } catch {
        failed = true;
    }
    if (!failed || calls !== 1 || m.len() !== 2 || m.containsKey("missing")) {
        throw new Error("Missing key on assignment");
    }
    failed = false;
    try {
        m["missing"] += bump(calls);
    } catch {
        failed = true;
    }
    if (!failed || calls !== 1 || m.len() !== 2 || m.containsKey("missing")) {
        throw new Error("Missing key on compound update");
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
