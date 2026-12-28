function write(cell: Atomic<int32>): void { cell.store(-7); }

function second(cell: Mutex<int32>): void {
    using guard = cell.lock();
    guard.value = 100;
}

function leave(cell: Mutex<int32>): void {
    using guard = cell.lock();
    if (guard.value !== 4) throw new Error("previous change");
    guard.value = 9;
    throw new Error("leave");
}

function mutex(): void {
    const cell = new Mutex<int32>(3);
    {
        using guard = cell.lock();
        if (guard.value !== 3) throw new Error("initial");
        guard.value += 1;
        let refused = false;
        try {
            second(cell);
        } catch (e) { refused = true; }
        if (!refused || guard.value !== 4) throw new Error("reentry");
    }
    try {
        leave(cell);
    } catch (e) {
        if (e.message !== "leave") throw move(e);
    }
    using next = cell.lock();
    if (next.value !== 9) throw new Error("release after failure");
}

function note(log: Atomic<int32>, digit: int32, result: int32): int32 {
    log.store(log.load() * 10 + digit);
    return result;
}

function fail(): int32 { throw new Error("preparation"); }

function exchange(): void {
    const cell = new Atomic<int32>(0);
    const log = new Atomic<int32>(0);
    if (cell.compareExchange(0, 7) !== 0) throw new Error("success");
    if (cell.compareExchange(note(log, 1, 0), note(log, 2, 9)) !== 7) throw new Error("mismatch");
    if (cell.load() !== 7 || cell.compareExchange(7, 7) !== 7) throw new Error("unchanged");
    try {
        cell.compareExchange(note(log, 3, 7), fail());
        throw new Error("expected failure");
    } catch (e) {
        if (e.message !== "preparation" || cell.load() !== 7 || log.load() !== 123) throw move(e);
    }
    const flag = new Atomic<boolean>(false);
    if (flag.compareExchange(false, true) || !flag.load()) throw new Error("Boolean exchange");
}

export function main(): void {
    exchange();
    const cell = new Atomic<int32>(4);
    if (cell.load() !== 4) throw new Error("initial value");
    write(cell);
    if (cell.load() !== -7) throw new Error("store");
    const flag = new Atomic<boolean>(false);
    flag.store(true);
    if (!flag.load()) throw new Error("flag");
    mutex();
}
