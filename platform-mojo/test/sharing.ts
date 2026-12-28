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
        if (e.message !== "leave") throw e;
    }
    using next = cell.lock();
    if (next.value !== 9) throw new Error("release after failure");
}

export function main(): void {
    const cell = new Atomic<int32>(4);
    if (cell.load() !== 4) throw new Error("initial value");
    write(cell);
    if (cell.load() !== -7) throw new Error("store");
    const flag = new Atomic<boolean>(false);
    flag.store(true);
    if (!flag.load()) throw new Error("flag");
    mutex();
}
