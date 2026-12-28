function record(cell: Atomic<int32>, digit: int32): int32 {
    cell.store(cell.load() * 10 + digit);
    return digit;
}

function atomic(): void {
    const cell = new Atomic<int32>(7);
    const trace = new Atomic<int32>(0);
    if (cell.compareExchange(record(trace, 7), record(trace, 8)) !== 7) throw new Error("success");
    if (cell.compareExchange(record(trace, 7), record(trace, 9)) !== 8) throw new Error("mismatch");
    if (cell.load() !== 8 || trace.load() !== 7879) throw new Error("argument order");
    const flag = new Atomic<boolean>(false);
    if (flag.compareExchange(false, true) || !flag.load()) throw new Error("truth");
}

function acquire(cell: Mutex<int32>): void {
    using guard = cell.lock();
    guard.value = 6;
}

function fail(cell: Mutex<int32>): void {
    using guard = cell.lock();
    if (guard.value !== 6) throw new Error("ordinary end");
    guard.value = 7;
    throw new Error("after store");
}

function locks(): void {
    const cell = new Mutex<int32>(5);
    {
        using guard = cell.lock();
        let refused = false;
        try { acquire(cell); } catch { refused = true; }
        if (!refused || guard.value !== 5) throw new Error("second acquisition");
    }
    acquire(cell);
    try { fail(cell); } catch (e) {
        if (e.message !== "after store") throw move(e);
    }
    using again = cell.lock();
    if (again.value !== 7) throw new Error("failing exit");
}

export function main(): void {
    atomic();
    locks();
}
