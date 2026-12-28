class Ticket {
    readonly id: uint32;
    readonly ends: Shared<Atomic<uint32>>;
    constructor(id: uint32, log: Shared<Atomic<uint32>>) {
        this.id = id;
        this.ends = copy(log);
    }
    @drop end(this: mut<Ticket>): void {
        this.ends.value.store(this.ends.value.load() * 10 + this.id);
    }
}

function owners(log: Shared<Atomic<uint32>>): void {
    let rows: Ticket[] = [];
    if (rows.count !== 0) throw new Error("new");
    rows.reserve(4);
    const first = new Ticket(1, log);
    rows.add(move(first));
    rows.add(new Ticket(2, log));
    rows.reserve(1);
    if (rows.count !== 2 || rows[0].id !== 1 || rows[1].id !== 2 || log.value.load() !== 0) throw new Error("reserve");
    {
        const old = replace(rows[0], new Ticket(3, log));
        if (old.id !== 1 || rows[0].id !== 3 || log.value.load() !== 0) throw new Error("replace");
    }
    if (log.value.load() !== 1) throw new Error("old owner");
    {
        const last = rows.remove(rows.count - 1);
        if (last.id !== 2 || rows.count !== 1 || log.value.load() !== 1) throw new Error("push");
    }
    if (log.value.load() !== 12) throw new Error("last owner");
}

function take(rows: mut<(int32 | null)[]>): int32 | null {
    return rows.remove(rows.count === 0 ? 0 : rows.count - 1);
}

function nullable(): void {
    let rows: (int32 | null)[] = [null];
    if (take(rows) !== null || rows.count !== 0) throw new Error("stored null");
    try {
        take(rows);
    } catch (e) {
        if (rows.count !== 0 || e.message === "") throw new Error("empty removal");
        return;
    }
    throw new Error("empty accepted");
}

function length(values: Slice<int32>): uint32 { return values.count; }
function invalid(rows: int32[], start: uint32, end: uint32): void {
    try {
        length(rows.slice(start, end));
    } catch (e) { return; }
    throw new Error("invalid view");
}

function view(): void {
    const rows: int32[] = [1, 2, 3, 4];
    const middle = rows.slice(1, 3);
    if (middle.count !== 2 || middle[0] !== 2 || middle[1] !== 3) throw new Error("middle");
    if (length(rows.slice(4, 4)) !== 0) throw new Error("suffix");
    invalid(rows, 2, 1);
    invalid(rows, 1, 5);
}

function matches(actual: int32 | null, expected: int32): boolean {
    return actual !== null && actual === expected;
}

function equal(left: string, right: string, one: int32, flag: boolean): void {
    let keys = new Map<string, int32>();
    keys.set(left, 9);
    keys.set("e\u0301", 5);
    if (!matches(keys.get(right), 9) || !matches(keys.get("e\u0301"), 5)) throw new Error("hash");
    keys.set(right, 7);
    if (keys.count !== 2 || !matches(keys.get(left), 7)) throw new Error("same key");
    if (left !== right || left === "e\u0301" || one !== 1 || flag === false) throw new Error("keys");
}

export function main(): void {
    const log = new Shared<Atomic<uint32>>(new Atomic<uint32>(0));
    owners(log);
    if (log.value.load() !== 123) throw new Error("remaining owner");
    nullable();
    view();
    const text = "xé";
    equal("é", text.slice(text.start.next() ?? text.end, text.end), 1, true);
}
