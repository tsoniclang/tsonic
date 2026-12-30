import { Mutex } from "common:mutex";
function reenter(lock: Mutex<uint32>): void {
    try {
        lock.lock();
    } catch {
        return;
    }
    throw new Error("Reentered");
}
function fail(lock: Mutex<uint32>): void {
    try {
        let held = lock.lock();
        held.value += 1;
        throw new Error("Failure");
    } catch {
        return;
    }
}
export function main(): void {
    const lock = new Mutex<uint32>(0);
    {
        let held = lock.lock();
        held.value += 1;
        reenter(lock);
        held.value += 1;
    }
    {
        const again = lock.lock();
        if (again.value !== 2) {
            throw new Error("Early unlock");
        }
    }
    fail(lock);
    {
        const afterFailure = lock.lock();
        if (afterFailure.value !== 3) {
            throw new Error("Leaked guard");
        }
    }
    {
        const first = lock.lock();
        const moved = move(first);
        reenter(lock);
        if (moved.value !== 3) {
            throw new Error("Lost grant");
        }
    }
    const reacquired = lock.lock();
    if (reacquired.value !== 3) {
        throw new Error("Lost value");
    }
}
