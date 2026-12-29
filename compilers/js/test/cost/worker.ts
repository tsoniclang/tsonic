import { Atomic } from "common:atomic";
import { Mutex } from "common:mutex";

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
        let guard = mutex.lock();
        guard.value += 1;
    }
    let last = mutex.lock();
    return last.value;
}
