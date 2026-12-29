// Code outside can have both, so they are in shared memory.
export function given(cell: Atomic<int32>, mutex: Mutex<int32>): void {}

export function atomic(n: uint32): int32 {
    const cell = new Atomic<int32>(0);
    for (let i: uint32 = 0; i < n; i += 1) {
        cell.store(cell.load() + 1);
    }
    return cell.load();
}

export function locked(n: uint32): int32 {
    const mutex = new Mutex<int32>(0);
    for (let i: uint32 = 0; i < n; i += 1) {
        using guard = mutex.lock();
        guard.value += 1;
    }
    using last = mutex.lock();
    return last.value;
}
