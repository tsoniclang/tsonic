import { Mutex, MutexGuard } from "./sync/lock";
import { BoundWait } from "./sync/wait";

export { Mutex, MutexGuard } from "./sync/lock";

export class Condvar<T> {
    private readonly set: BoundWait;

    constructor(mutex: Mutex<T>) { this.set = mutex.bind(); }

    wait(g: mut<MutexGuard<T>>): void { g.park(this.set); }
    notifyOne(): void { this.set.notifyOne(); }
    notifyAll(): void { this.set.notifyAll(); }
}

export function condition<T>(mutex: Mutex<T>): Condvar<T> {
    return new Condvar<T>(mutex);
}
