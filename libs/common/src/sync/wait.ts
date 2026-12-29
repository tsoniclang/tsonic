import { WaitSet } from "platform:threads";
import type { MutexGuard } from "./lock";

export class Condvar {
    private readonly set: WaitSet;

    constructor() {
        this.set = new WaitSet();
    }

    wait<T>(g: mut<MutexGuard<T>>): void {
        g.park(this.set);
    }
    notifyOne(): void {
        this.set.notifyOne();
    }
    notifyAll(): void {
        this.set.notifyAll();
    }
}
