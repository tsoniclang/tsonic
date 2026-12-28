import { Arc } from "../arc";
import { operators } from "lang:arithmetic";
import { Clone } from "lang:capabilities";
import { Mutex } from "../mutex";
import { Condvar, condition } from "../mutex";
import { Wake } from "../tasks/completion";

export type Pending = { notice: Notice, task: Task<void> };

export class Notice implements Clone {
    private readonly signal: Wake;

    private constructor() { this.signal = new Wake(); }

    static open(): Pending {
        const notice = new Notice();
        const task = notice.signal.wait();
        return { notice: move(notice), task: move(task) };
    }

    wake(): void { this.signal.wake(); }
}

// The local executor needs no native wait set. Only the blocking
// operations reach the unsupported provider. No blocking wait can enroll.
export class Gate<T> {
    private constructor(signal: owned<Wake>) {
        this.signal = move(signal);
}

    [operators.clone](this: Notice): Notice {
        return new Notice(this.signal.clone());
    }

    constructor(mutex: Mutex<T>) {}

    waitSet(mutex: Mutex<T>): Arc<Condvar<T>> {
        return new Arc<Condvar<T>>(condition<T>(mutex));
    }

    notify(all: boolean): void {}
}
