import { Arc } from "../arc";
import { operators } from "lang:arithmetic";
import { Clone } from "lang:capabilities";
import { Mutex } from "../mutex";
import { Condvar, condition } from "../mutex";
import type { Port } from "../executor/posts";
import { posted } from "../executor/broker";

export type Pending = { notice: Notice, task: Task<void> };

export class Notice implements Clone {
    private readonly port: Port;
    private readonly ticket: uint64;

    [operators.clone](this: Notice): Notice {
        return new Notice(this.port.clone(), this.ticket);
    }

    private constructor(port: owned<Port>, ticket: uint64) {
        this.port = move(port);
        this.ticket = ticket;
    }

    static open(): Pending {
        const { port, ticket, task } = posted();
        const notice = new Notice(move(port), ticket);
        return { notice: move(notice), task: move(task) };
    }

    wake(): void { this.port.post(this.ticket); }
}

export class Gate<T> {
    private readonly set: Arc<Condvar<T>>;

    constructor(mutex: Mutex<T>) { this.set = new Arc<Condvar<T>>(condition<T>(mutex)); }

    waitSet(mutex: Mutex<T>): Arc<Condvar<T>> { return this.set.clone(); }

    notify(all: boolean): void {
        if (all) this.set.value.notifyAll();
        else this.set.value.notifyOne();
    }
}
