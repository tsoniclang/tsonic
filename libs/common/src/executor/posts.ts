import { Arc } from "../arc";
import { operators } from "lang:arithmetic";
import { Clone } from "lang:capabilities";
import { Mutex } from "../mutex";
import { damaged } from "../host-failure";
import { Inbox } from "../threads/inbox";
import type { Wake } from "./drive";

// The owner keeps the task. Only the port and its ticket travel.
export type Posted = { port: Port; ticket: uint64; task: Task<void> };

// Numeric posts cannot block the thread which makes the next turn possible.
export class Port implements Clone {
    private readonly inbox: Arc<Mutex<Inbox<uint64>>>;
    private readonly writer: Wake;

    private constructor(inbox: owned<Arc<Mutex<Inbox<uint64>>>>, writer: owned<Wake>) {
        this.inbox = move(inbox);
        this.writer = move(writer);
    }

    [operators.clone](this: Port): Port {
        return new Port(this.inbox.clone(), this.writer.clone());
    }

    constructor(writer: owned<Wake>) {
        this.inbox = new Arc<Mutex<Inbox<uint64>>>(new Mutex<Inbox<uint64>>(new Inbox<uint64>(4294967295)));
        this.writer = move(writer);
    }

    post(ticket: uint64): void {
        try {
            let notify = false;
            {
                let guard = this.inbox.value.lock();
                if (guard.value.closed()) {
                    return;
                }
                if (guard.value.full()) {
                    throw new Error("Channel capacity exceeded");
                }
                notify = guard.value.admit(ticket);
            }
            if (notify) {
                this.writer.signal();
            }
        } catch {
            damaged("Cannot post a ticket to the sleeping executor");
        }
    }

    take(): uint64[] | null {
        let guard = this.inbox.value.lock();
        return guard.value.batch();
    }

    pending(): boolean {
        let guard = this.inbox.value.lock();
        return guard.value.pending();
    }

    retire(force: boolean): boolean {
        {
            let guard = this.inbox.value.lock();
            if (guard.value.closed()) {
                return true;
            }
            if (!force && guard.value.pending()) {
                return false;
            }
            guard.value.abandon();
        }
        this.writer.signal();
        return true;
    }
}

export function post(port: Port, ticket: uint64): void {
    port.post(ticket);
}
