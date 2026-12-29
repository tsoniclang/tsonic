import { Atomic } from "common:atomic";
import { Mutex } from "common:mutex";
import { Rc, Weak } from "common:rc";
import type { IncomingMessage } from "../http";
import type { IncomingMessageHandle } from "./handles";
import { Wake } from "common:tasks/completion";

export class ResponseHandlerEntry {
    readonly id: uint64;
    readonly closed: Atomic<boolean>;
    readonly handler: (response: owned<IncomingMessage>) => Task<void>;

    constructor(id: uint64, handler: owned<(response: owned<IncomingMessage>) => Task<void>>) {
        this.id = id;
        this.closed = new Atomic<boolean>(false);
        this.handler = move(handler);
    }
}

export class ResponseWait {
    readonly id: uint64;
    readonly wake: Wake;

    constructor(id: uint64, wake: Wake) {
        this.id = id;
        this.wake = wake.clone();
    }
}

export class RequestState {
    response: IncomingMessageHandle | null;
    failure: string | null;
    delivered: uint32;
    waiters: ResponseWait[];
    handlers: Rc<ResponseHandlerEntry>[];
    nextId: uint64;

    constructor() {
        let waiters: ResponseWait[] = [];
        let handlers: Rc<ResponseHandlerEntry>[] = [];
        this.response = null;
        this.failure = null;
        this.delivered = 0;
        this.waiters = move(waiters);
        this.handlers = move(handlers);
        this.nextId = 0;
    }
}

export function removeResponseHandler(state: Weak<Mutex<RequestState>>, target: Weak<ResponseHandlerEntry>): void {
    const entry = target.upgrade();
    if (entry === null) {
        return;
    }
    entry.value.closed.store(true);
    const live = state.upgrade();
    if (live === null) {
        return;
    }
    const id = entry.value.id;
    let removed: Rc<ResponseHandlerEntry> | null = null;
    {
        let guard = live.value.lock();
        for (let i: uint32 = 0; i < guard.value.handlers.len(); i += 1) {
            if (guard.value.handlers[i].value.id === id) {
                removed = guard.value.handlers.remove(i);
                break;
            }
        }
    }
}

export function cancelResponseWait(state: Rc<Mutex<RequestState>>, id: uint64): void {
    let guard = state.value.lock();
    for (let i: uint32 = 0; i < guard.value.waiters.len(); i += 1) {
        if (guard.value.waiters[i].id === id) {
            guard.value.waiters.remove(i);
            break;
        }
    }
}
