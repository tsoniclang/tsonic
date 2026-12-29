import { startsWith } from "common:text";
import { Clone } from "lang:capabilities";
import { Wake } from "common:tasks/completion";

export function prematureCloseMessage(): string {
    return "ERR_STREAM_PREMATURE_CLOSE: Premature close";
}

export function destroyedMessage(): string {
    return "ERR_STREAM_DESTROYED: The stream is destroyed";
}

export function busyReadMessage(): string {
    return "ERR_STREAM_BUSY: A read is already pending";
}

export function writeAfterEndMessage(): string {
    return "ERR_STREAM_WRITE_AFTER_END: Write after end";
}

export function isPrematureClose(message: string): boolean {
    return message.startsWith("ERR_STREAM_PREMATURE_CLOSE");
}

export function chooseError(current: string | null, incoming: string): string {
    if (current === null) {
        return incoming.clone();
    }
    if (isPrematureClose(current) && !isPrematureClose(incoming)) {
        return incoming.clone();
    }
    return current.clone();
}

export class WaitTicket implements Clone {
    readonly id: uint64;
    readonly wake: Wake;

    constructor(id: uint64, wake: owned<Wake>) {
        this.id = id;
        this.wake = move(wake);
    }
}

export class WaiterSet {
    private nextId: uint64;
    private items: WaitTicket[];

    constructor() {
        this.nextId = 0;
        this.items = [];
    }

    add(this: mut<WaiterSet>): WaitTicket {
        this.nextId += 1;
        const ticket = new WaitTicket(this.nextId, new Wake());
        this.items.push(ticket.clone());
        return move(ticket);
    }

    remove(this: mut<WaiterSet>, id: uint64): void {
        let index: uint32 = 0;
        while (index < this.items.len()) {
            if (this.items[index].id === id) {
                this.items.remove(index);
                return;
            }
            index += 1;
        }
    }

    drain(this: mut<WaiterSet>): Wake[] {
        let wakes: Wake[] = [];
        wakes.reserve(this.items.len());
        for (let i: uint32 = 0; i < this.items.len(); i += 1) {
            wakes.push(this.items[i].wake.clone());
        }
        this.items.clear();
        return move(wakes);
    }

    // A caller only waits for its turn while the stream has no error.
    isFirst(id: uint64): boolean {
        return this.items[0].id === id;
    }

    leave(this: mut<WaiterSet>, id: uint64): Wake[] {
        const first = this.isFirst(id);
        this.remove(id);
        let wakes: Wake[] = [];
        if (first && this.items.len() > 0) {
            wakes.push(this.items[0].wake.clone());
        }
        return move(wakes);
    }
}

export class WriteQueue {
    tickets: WaiterSet;
    requested: boolean;

    constructor() {
        this.tickets = new WaiterSet();
        this.requested = false;
    }

    reserve(this: mut<WriteQueue>, ending: boolean, closed: boolean, failure: string | null): WaitTicket | null {
        if (failure !== null) {
            if (closed && isPrematureClose(failure)) {
                throw new Error(destroyedMessage());
            }
            throw new Error(failure.clone());
        }
        if (closed) {
            throw new Error(destroyedMessage());
        }
        if (this.requested) {
            if (!ending) {
                throw new Error(writeAfterEndMessage());
            }
            return null;
        }
        if (ending) {
            this.requested = true;
        }
        return this.tickets.add();
    }
}

export { ByteQueue } from "common:streams/bytes";

export function appendWakes(target: mut<Wake[]>, source: owned<Wake[]>): void {
    for (let i: uint32 = 0; i < source.len(); i += 1) {
        target.push(source[i].clone());
    }
}

export function wakeAll(wakes: owned<Wake[]>): void {
    for (let i: uint32 = 0; i < wakes.len(); i += 1) {
        wakes[i].wake();
    }
}
