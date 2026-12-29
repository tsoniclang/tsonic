import { Atomic } from "common:atomic";
import { Mutex } from "common:mutex";
import { replace } from "common:ownership";
import { Rc } from "common:rc";
import { Clone } from "lang:capabilities";
import { drop } from "lang:classes";
import { AsyncSequence } from "lang:sequences";

import { Wake } from "common:tasks/completion";
import { background } from "common:tasks";
import { reportError } from "../subscriptions/report";
import { ByteCursor, NativeReadableStream, nativeReadableStreamFromSequence } from "./host.js";

// A Web stream is locked before the first request. Even a sequence
// dropped without a request must release the lock.
class Lease {
    readonly cursor: ByteCursor;

    constructor(cursor: ByteCursor) {
        this.cursor = cursor;
    }

    @drop
    release(this: mut<Lease>): void {
        try {
            this.cursor.close();
        } catch (error) {
            reportError(move(error));
        }
    }
}

async function* read(lease: owned<Lease>): AsyncSequence<uint8[]> {
    try {
        while (true) {
            const bytes = await lease.cursor.next();
            if (bytes === null) {
                return;
            }
            yield move(bytes);
        }
    } finally {
        lease.cursor.close();
    }
}

export function valuesOf(cursor: ByteCursor): AsyncSequence<uint8[]> {
    return read(new Lease(cursor));
}

class Reply {
    source: AsyncSequence<uint8[]> | null;
    data: uint8[] | null;
    failure: Error | null;

    constructor(source: owned<AsyncSequence<uint8[]>>) {
        this.source = move(source);
        this.data = null;
        this.failure = null;
    }
}

class Pull implements Clone {
    readonly request: Wake;
    readonly ready: Wake;
    readonly reply: Rc<Mutex<Reply>>;

    readonly closed: Rc<Atomic<boolean>>;

    constructor(source: owned<AsyncSequence<uint8[]>>) {
        this.closed = new Rc<Atomic<boolean>>(new Atomic<boolean>(false));
        this.request = new Wake();
        this.ready = new Wake();
        this.reply = new Rc<Mutex<Reply>>(new Mutex<Reply>(new Reply(move(source))));
    }
}

async function produce(source: owned<AsyncSequence<uint8[]>>, pull: owned<Pull>): Task<void> {
    try {
        for await (const part of move(source)) {
            {
                let guard = pull.reply.value.lock();
                guard.value.data = move(part);
            }
            pull.ready.wake();
            await pull.request.wait();
            if (pull.closed.value.load()) {
                break;
            }
        }
    } catch (error) {
        let guard = pull.reply.value.lock();
        guard.value.failure = move(error);
    }
    pull.ready.wake();
}

async function receive(pull: owned<Pull>): Task<uint8[] | null> {
    let source: AsyncSequence<uint8[]> | null = null;
    {
        let guard = pull.reply.value.lock();
        source = replace(guard.value.source, null);
    }
    if (source !== null) {
        background(produce(move(source), pull.clone()));
    } else {
        pull.request.wake();
    }
    await pull.ready.wait();
    let guard = pull.reply.value.lock();
    const problem = replace(guard.value.failure, null);
    if (problem !== null) {
        throw move(problem);
    }
    return replace(guard.value.data, null);
}

class Producer {
    private readonly pull: Pull;

    constructor(source: owned<AsyncSequence<uint8[]>>) {
        this.pull = new Pull(move(source));
    }

    next(): Task<uint8[] | null> {
        return receive(this.pull.clone());
    }

    @drop
    release(this: mut<Producer>): void {
        try {
            this.pull.closed.value.store(true);
            this.pull.request.wake();
        } catch (error) {
            reportError(move(error));
        }
    }
}

export function sourceStream(source: owned<AsyncSequence<uint8[]>>): NativeReadableStream {
    const producer = new Producer(move(source));
    return nativeReadableStreamFromSequence(move((): Task<uint8[] | null> => producer.next()));
}
