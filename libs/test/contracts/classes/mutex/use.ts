import { Mutex } from "common:mutex";
function reenter(lock: Mutex<uint32>): void {
    try {
        lock.lock();
    } catch {
        return;
    }
    throw new Error("Reentered");
}
export function main(): void {
    const lock = new Mutex<uint32>(0);
    {
        let held = lock.lock();
        held.value += 1;
        reenter(lock);
        held.value += 1;
    }
    const again = lock.lock();
    if (again.value !== 2) {
        throw new Error("Early unlock");
    }
}
