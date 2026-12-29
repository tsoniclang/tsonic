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
export class PostQueue implements Clone {
    private readonly inbox: Arc<Mutex<Inbox<uint64>>>;

    private constructor(inbox: owned<Arc<Mutex<Inbox<uint64>>>>) {
        this.inbox = move(inbox);
    }

    [operators.clone](this: PostQueue): PostQueue {
        return new PostQueue(this.inbox.clone());
    }

    constructor() {
        this.inbox = new Arc<Mutex<Inbox<uint64>>>(new Mutex<Inbox<uint64>>(new Inbox<uint64>(4294967295)));
    }

    admit(ticket: uint64): boolean {
        let guard = this.inbox.value.lock();
        if (guard.value.closed()) {
            return false;
        }
        if (guard.value.full()) {
            throw new Error("Channel capacity exceeded");
        }
        return guard.value.admit(ticket);
    }

    take(): uint64[] | null {
        let guard = this.inbox.value.lock();
        return guard.value.batch();
    }

    pending(): boolean {
        let guard = this.inbox.value.lock();
        return guard.value.pending();
    }

    // Only the caller that closes the queue must ring the writer.
    retire(force: boolean): boolean | null {
        let guard = this.inbox.value.lock();
        if (guard.value.closed()) {
            return null;
        }
        if (!force && guard.value.pending()) {
            return false;
        }
        guard.value.abandon();
        return true;
    }
}

export class Port implements Clone {
    private readonly queue: PostQueue;
    private readonly writer: Wake;

    constructor(writer: owned<Wake>, queue: owned<PostQueue>) {
        this.writer = move(writer);
        this.queue = move(queue);
    }

    [operators.clone](this: Port): Port {
        return new Port(this.writer.clone(), this.queue.clone());
    }

    post(ticket: uint64): void {
        try {
            if (this.queue.admit(ticket)) {
                this.writer.signal();
            }
        } catch {
            damaged("Cannot post a ticket to the sleeping executor");
        }
    }

    take(): uint64[] | null {
        return this.queue.take();
    }

    pending(): boolean {
        return this.queue.pending();
    }

    retire(force: boolean): boolean {
        const closed = this.queue.retire(force);
        if (closed === null) {
            return true;
        }
        if (closed) {
            this.writer.signal();
        }
        return closed;
    }
}

export function post(port: Port, ticket: uint64): void {
    port.post(ticket);
}
