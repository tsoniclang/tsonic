import { Copyable } from "lang:capabilities";
import { Mutex } from "lang:threads";
import { Condition, condition } from "platform:threads";
import { Wake } from "../tasks/completion";

export type Pending = { notice: Notice, task: Task<void> };

export class Notice implements Copyable {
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
    constructor(mutex: Mutex<T>) {}

    waitSet(mutex: Mutex<T>): Shared<Condition<T>> {
        return new Shared<Condition<T>>(condition<T>(mutex));
    }

    notify(all: boolean): void {}
}
