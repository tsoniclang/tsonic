class Owner {
    readonly value: int32;
    private readonly log: Shared<Atomic<int32>>;

    constructor(value: int32, log: Shared<Atomic<int32>>) {
        this.value = value;
        this.log = copy(log);
    }

    @drop end(this: mut<Owner>): void {
        this.log.value.store(this.log.value.load() * 10 + this.value);
    }
}

function storage(log: Shared<Atomic<int32>>): void {
    let rows: Owner[] = [];
    if (rows.count !== 0) throw new Error("new");
    rows.reserve(8);
    for (let i: int32 = 1; i <= 3; i += 1) {
        const entry = new Owner(i, log);
        rows.add(move(entry));
    }
    rows.reserve(1);
    if (rows.count !== 3 || log.value.load() !== 0) throw new Error("reservation changed owners");
    {
        const old = replace(rows[1], new Owner(4, log));
        if (old.value !== 2 || rows[1].value !== 4 || log.value.load() !== 0) throw new Error("exchange");
    }
    if (log.value.load() !== 2) throw new Error("old end");
    {
        const last = rows.remove(rows.count - 1);
        if (last.value !== 3 || rows.count !== 2 || rows[0].value !== 1) throw new Error("order");
    }
    if (log.value.load() !== 23) throw new Error("removed end");
    rows.remove(1);
    rows.remove(0);
}

function last(rows: mut<(string | null)[]>): string | null {
    return rows.remove(rows.count === 0 ? 0 : rows.count - 1);
}

function nullable(): void {
    let rows: (string | null)[] = [];
    rows.add(null);
    if (last(rows) !== null || rows.count !== 0) throw new Error("stored null");
    try {
        last(rows);
    } catch (e) {
        if (rows.count !== 0 || e.message.isEmpty) throw new Error("empty removal changed the list");
        return;
    }
    throw new Error("missing empty failure");
}

function count(rows: Slice<int32>): uint32 { return rows.count; }

function views(): void {
    const rows: int32[] = [8, 9, 10, 11];
    const part = rows.slice(1, 3);
    if (part.count !== 2 || part[0] !== 9 || part[1] !== 10) throw new Error("half-open view");
    if (count(rows.slice(4, 4)) !== 0) throw new Error("end view");
    let failures: uint32 = 0;
    try { count(rows.slice(2, 1)); } catch { failures += 1; }
    try { count(rows.slice(4, 5)); } catch { failures += 1; }
    if (failures !== 2) throw new Error("invalid range accepted");
}

function keys(text: string): void {
    let table = new Map<string, int32>();
    table.set("é", 1);
    table.set("e\u0301", 2);
    const key = text.slice(text.start.next() ?? text.end, text.end);
    if (key !== "é" || key === "e\u0301" || table.get(key) !== 1) throw new Error("text identity");
    table.set(key, 3);
    if (table.count !== 2 || table.get("é") !== 3 || table.get("e\u0301") !== 2) throw new Error("text bucket");
    let flags = new Map<boolean, int32>();
    flags.set(true, 1);
    flags.set(false, 2);
    if (flags.get(false) !== 2 || flags.get(true) !== 1) throw new Error("boolean key");
}

export function main(): void {
    const log = new Shared<Atomic<int32>>(new Atomic<int32>(0));
    storage(log);
    if (log.value.load() !== 2341) throw new Error("each owner must end once");
    nullable();
    views();
    keys("xé");
}
