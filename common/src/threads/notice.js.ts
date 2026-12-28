import { Copyable } from "lang:capabilities";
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
