import { attr, native } from "lang:attributes";
import { unsafe } from "lang:unsafe";
import { Lock, WaitSet } from "platform:threads";
import { Arc } from "../arc";

// This binding retains only the lock identity. The protected payload
// can be released before the last wait set goes away.
attr({ wait: native({ requires: { text: "Hold this lock exclusively without outstanding content loans throughout the wait." } }) })
export class BoundWait {
    private readonly lock: Arc<Lock>;
    private readonly set: WaitSet;

    constructor(lock: Arc<Lock>) {
        this.lock = lock.clone();
        this.set = new WaitSet();
    }

    notifyOne(): void { this.set.notifyOne(); }
    notifyAll(): void { this.set.notifyAll(); }

    wait(lock: Arc<Lock>): void {
        if (!this.lock.ptrEq(lock)) throw new Error("The condition belongs to another mutex");
        unsafe(() => this.set.wait(lock.value));
    }
}
