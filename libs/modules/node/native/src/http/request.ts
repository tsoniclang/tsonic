import { Mutex } from "common:mutex";
import { Rc, Weak } from "common:rc";
import { drop } from "lang:classes";

import { EventSubscription } from "../events";
import { Listeners, dispatch, emitError, uncaught } from "../events/transport";
import { Observer, readResponse } from "common:network/client";
import { Connection } from "common:network/connection";
import { Head } from "common:network/headers";
import type { Duplex } from "../stream";
import { Exchange, Input, IncomingMessageHandle, notify, report, headersOf } from "./handles";
import { Headers } from "./headers";
import { IncomingMessage } from "./incoming";
import { Lease } from "./agent";
import { Writer } from "./outgoing";
import { upgraded } from "./upgrade";

type Reply = (response: owned<IncomingMessage>) => Task<void>;
type Upgrade = (response: owned<IncomingMessage>, socket: owned<Duplex>, head: owned<uint8[]>) => Task<void>;
type Information = (statusCode: uint32, headers: owned<Headers>) => void;
type Timeout = () => Task<void>;

class SavedReply {
    input: Rc<Input> | null;
    readers: uint32;
    released: boolean;

    constructor() {
        this.input = null;
        this.readers = 0;
        this.released = false;
    }
}

export class Request {
    readonly writer: Rc<Writer>;
    readonly result: Mutex<SavedReply>;
    readonly replies: Listeners<Reply>;
    readonly information: Listeners<Information>;
    readonly upgrades: Listeners<Upgrade>;
    readonly timeouts: Listeners<Timeout>;
    readonly aborted: Listeners<() => void>;

    constructor(writer: owned<Rc<Writer>>) {
        this.writer = move(writer);
        this.result = new Mutex<SavedReply>(new SavedReply());
        this.replies = new Listeners<Reply>();
        this.information = new Listeners<Information>();
        this.upgrades = new Listeners<Upgrade>();
        this.timeouts = new Listeners<Timeout>();
        this.aborted = new Listeners<() => void>();
    }

    @drop
    release(this: mut<Request>): void {
        try {
            {
                let guard = this.result.lock();
                if (guard.value.input !== null) {
                    return;
                }
            }
            this.writer.value.exchange.value.end(false, false);
        } catch (error) {
            uncaught(move(error));
        }
    }

    releaseReply(): void {
        {
            let guard = this.result.lock();
            guard.value.released = true;
            if (guard.value.readers === 0) {
                guard.value.input = null;
            }
        }
        this.replies.clear();
    }

    report(error: Error): void {
        if (this.writer.value.exchange.value.closed.load()) {
            report(this.writer.value.exchange.value.errors, error);
        } else {
            this.writer.value.exchange.value.fail(error);
        }
    }

    watch(task: owned<Task<void>>): void {
        const owner = this.writer.value.exchange.downgrade();
        const errors = this.writer.value.exchange.value.errors.active();
        dispatch(
            move(task),
            move((error: Error): void => {
                const live = owner.upgrade();
                if (live === null || live.value.closed.load()) {
                    emitError(errors, error);
                } else {
                    live.value.fail(error);
                }
            }),
        );
    }

    respond(handler: owned<Reply>): origins<EventSubscription, handler> {
        let input: Rc<Input> | null = null;
        {
            let guard = this.result.lock();
            if (guard.value.released) {
                return new EventSubscription(move((): void => {}));
            }
            input = guard.value.input.clone();
        }
        if (input === null && !this.writer.value.exchange.value.closed.load()) {
            return this.replies.add(move(handler));
        }
        if (input !== null) {
            try {
                this.watch(handler(new IncomingMessage(new IncomingMessageHandle(move(input)))));
            } catch (error) {
                this.report(error);
            }
        }
        return new EventSubscription(move((): void => {}));
    }

    publish(input: Rc<Input>): void {
        {
            let guard = this.result.lock();
            if (guard.value.released) {
                return;
            }
            guard.value.input = input.clone();
        }
        this.writer.value.exchange.value.changed.wake();
        for (const entry of this.replies.snapshot()) {
            if (entry.value.id.load() === 0) {
                continue;
            }
            try {
                this.watch(entry.value.handler(new IncomingMessage(new IncomingMessageHandle(input.clone()))));
            } catch (error) {
                this.report(error);
            }
        }
        this.replies.clear();
        input.value.finish();
    }

    inform(head: Head): void {
        for (const entry of this.information.snapshot()) {
            if (entry.value.id.load() !== 0) {
                entry.value.handler(head.status, headersOf(head.headers));
            }
        }
    }

    switchProtocol(input: Rc<Input>, wire: Connection): void {
        const duplex = upgraded(wire.clone());
        const bytes = input.value.rest();
        for (const entry of this.upgrades.snapshot()) {
            if (entry.value.id.load() === 0) {
                continue;
            }
            try {
                const message = new IncomingMessage(new IncomingMessageHandle(input.clone()));
                this.watch(entry.value.handler(move(message), duplex.clone(), [...bytes]));
            } catch (error) {
                this.report(error);
            }
        }
        this.writer.value.exchange.value.end(false, true);
    }

    timeout(): void {
        for (const entry of this.timeouts.snapshot()) {
            if (entry.value.id.load() === 0) {
                continue;
            }
            try {
                this.watch(entry.value.handler());
            } catch (error) {
                this.report(error);
            }
        }
    }

    abort(): void {
        this.releaseReply();
        if (this.writer.value.exchange.value.closed.load()) {
            return;
        }
        this.writer.value.exchange.value.reject(new Error("ECONNRESET: The request was aborted"));
        notify(this.aborted);
    }
}

class Notifications implements Observer {
    private readonly owner: Weak<Request>;

    constructor(owner: owned<Weak<Request>>) {
        this.owner = move(owner);
    }

    read(): void {
        const request = this.owner.upgrade();
        if (request !== null) {
            request.value.writer.value.exchange.value.idle.touch();
        }
    }

    inform(head: Head): void {
        const request = this.owner.upgrade();
        if (request !== null) {
            request.value.inform(head);
        }
    }

    ended(): void {
        throw new Error("ECONNRESET: socket hang up");
    }
}

async function receive(owner: owned<Weak<Request>>, exchange: owned<Rc<Exchange>>, method: string): Task<void> {
    try {
        let wire = exchange.value.wire();
        while (wire === null) {
            if (exchange.value.closed.load()) {
                return;
            }
            await exchange.value.changed.next();
            wire = exchange.value.wire();
        }
        if (wire === null) {
            return;
        }
        const result = await readResponse(wire.clone(), method, new Notifications(owner.clone()), null);
        const request = owner.upgrade();
        if (request === null || exchange.value.closed.load()) {
            return;
        }
        const { head, decoder } = move(result);
        const upgrade = decoder.upgraded();
        const input = new Rc<Input>(new Input(exchange.clone(), move(head), move(decoder)));
        if (upgrade) {
            request.value.switchProtocol(input, wire);
        } else {
            request.value.publish(input);
        }
    } catch (error) {
        exchange.value.fail(error);
    }
}

export class ClientRequestHandle {
    readonly writer: Rc<Writer>;
    readonly request: Rc<Request>;

    constructor(writer: owned<Rc<Writer>>) {
        const request = new Rc<Request>(new Request(writer.clone()));
        const weak = request.downgrade();
        writer.value.exchange.value.timeout.active().add(
            move((): void => {
                const active = weak.upgrade();
                if (active !== null) {
                    active.value.timeout();
                }
            }),
        );
        const exchange = writer.value.exchange.clone();
        receive(request.downgrade(), move(exchange), writer.value.method);
        this.writer = move(writer);
        this.request = move(request);
    }

    lease(): Rc<Lease> {
        const lease: borrow<Rc<Lease> | null> = this.writer.value.exchange.value.lease;
        if (lease === null) {
            throw new Error("ERR_INVALID_STATE: Missing client agent");
        }
        return lease.clone();
    }
}

export async function response(request: owned<Rc<Request>>): Task<IncomingMessage> {
    {
        let guard = request.value.result.lock();
        if (guard.value.released) {
            throw request.value.writer.value.exchange.value.failureOrClosed();
        }
        guard.value.readers += 1;
    }
    try {
        while (true) {
            {
                let guard = request.value.result.lock();
                const input: borrow<Rc<Input> | null> = guard.value.input;
                if (input !== null) {
                    return new IncomingMessage(new IncomingMessageHandle(input.clone()));
                }
            }
            if (request.value.writer.value.exchange.value.closed.load()) {
                throw request.value.writer.value.exchange.value.failureOrClosed();
            }
            await request.value.writer.value.exchange.value.changed.next();
        }
    } finally {
        let guard = request.value.result.lock();
        guard.value.readers -= 1;
        if (guard.value.readers === 0 && guard.value.released) {
            guard.value.input = null;
        }
    }
}
