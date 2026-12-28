import { Wake } from "common:events/wake";
import { background } from "common:tasks";
import { reportError } from "../subscriptions/report";
import { ByteCursor, NativeReadableStream, nativeReadableStreamFromSequence } from "./host.js";

// A Web stream is locked before the first request. Even a sequence
// dropped without a request must release the lock.
class Lease {
    readonly cursor: ByteCursor;

    constructor(cursor: ByteCursor) { this.cursor = cursor; }

    @drop
    release(this: mut<Lease>): void {
        try { this.cursor.close(); } catch (error) { reportError(move(error)); }
    }
}

async function* read(lease: owned<Lease>): AsyncSequence<uint8[]> {
    try {
        while (true) {
            const bytes = await lease.cursor.next();
            if (bytes === null) return;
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
    data: uint8[] | null;
    failure: Error | null;

    constructor() {
        this.data = null;
        this.failure = null;
    }
}

class Pull implements Copyable {
    readonly request: Wake;
    readonly ready: Wake;
    readonly reply: Shared<Mutex<Reply>>;

    constructor() {
        this.request = new Wake();
        this.ready = new Wake();
        this.reply = new Shared<Mutex<Reply>>(new Mutex<Reply>(new Reply()));
    }
}

async function produce(source: owned<AsyncSequence<uint8[]>>, pull: owned<Pull>): Task<void> {
    try {
        await pull.request.wait();
        for await (const part of move(source)) {
            {
                using guard = pull.reply.value.lock();
                guard.value.data = move(part);
            }
            pull.ready.wake();
            await pull.request.wait();
        }
    } catch (error) {
        using guard = pull.reply.value.lock();
        guard.value.failure = move(error);
    }
    pull.ready.wake();
}

async function receive(pull: owned<Pull>): Task<uint8[] | null> {
    pull.request.wake();
    await pull.ready.wait();
    using guard = pull.reply.value.lock();
    const problem = replace(guard.value.failure, null);
    if (problem !== null) throw move(problem);
    return replace(guard.value.data, null);
}

class Producer {
    private readonly pull: Pull;
    private readonly stop: () => void;

    constructor(source: owned<AsyncSequence<uint8[]>>) {
        const state = new Pull();
        this.pull = copy(state);
        this.stop = background(produce(move(source), move(state)));
    }

    next(): Task<uint8[] | null> { return receive(copy(this.pull)); }

    @drop
    release(this: mut<Producer>): void {
        try { this.stop(); } catch (error) { reportError(move(error)); }
    }
}

export function sourceStream(source: owned<AsyncSequence<uint8[]>>): NativeReadableStream {
    const producer = new Producer(move(source));
    return nativeReadableStreamFromSequence(move((): Task<uint8[] | null> => producer.next()));
}
