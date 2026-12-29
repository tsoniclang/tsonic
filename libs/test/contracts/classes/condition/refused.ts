import { Mutex, Condvar } from "common:mutex";

// Refuse the indicated use. LOAN02. The exclusive wait conflicts with a live projection.
export function main(): void {
    const lock = new Mutex<uint32[]>([1, 2]);
    const set = new Condvar();
    let g = lock.lock();
    const view = g.value.slice(0);
    set.wait(g);
    if (view[0] !== 1) {
        throw new Error("Loan crossed wait");
    }
}
