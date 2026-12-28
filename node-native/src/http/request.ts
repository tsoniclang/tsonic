import { drop } from "lang:classes";
import { Mutex } from "lang:threads";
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
    input: Shared<Input> | null;
    readers: uint32;
    released: boolean;

    constructor() {
        this.input = null;
        this.readers = 0;
        this.released = false;
    }
}

export class Request {
    readonly writer: Shared<Writer>;
    readonly result: Mutex<SavedReply>;
    readonly replies: Listeners<Reply>;
    readonly information: Listeners<Information>;
    readonly upgrades: Listeners<Upgrade>;
    readonly timeouts: Listeners<Timeout>;
    readonly aborted: Listeners<() => void>;

    constructor(writer: owned<Shared<Writer>>) {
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
                using guard = this.result.lock();
                if (guard.value.input !== null) return;
            }
            this.writer.value.exchange.value.end(false, false);
        } catch (error) {
            uncaught(move(error));
        }
    }

    releaseReply(): void {
        {
            using guard = this.result.lock();
            guard.value.released = true;
            if (guard.value.readers === 0) guard.value.input = null;
        }
        this.replies.clear();
    }

    report(error: Error): void {
        if (this.writer.value.exchange.value.closed.load()) report(this.writer.value.exchange.value.errors, error);
        else this.writer.value.exchange.value.fail(error);
    }

    watch(task: owned<Task<void>>): void {
        const owner = this.writer.value.exchange.weak();
        const errors = this.writer.value.exchange.value.errors.active();
        dispatch(move(task), move((error: Error): void => {
            const live = owner.upgrade();
            if (live === null || live.value.closed.load()) emitError(errors, error);
            else live.value.fail(error);
        }));
    }

    respond(handler: owned<Reply>): origins<EventSubscription, handler> {
        let input: Shared<Input> | null = null;
        {
            using guard = this.result.lock();
            if (guard.value.released) return new EventSubscription(move((): void => {}));
            input = copy(guard.value.input);
        }
        if (input === null && !this.writer.value.exchange.value.closed.load()) return this.replies.add(move(handler));
        if (input !== null) {
            try { this.watch(handler(new IncomingMessage(new IncomingMessageHandle(move(input))))); }
            catch (error) { this.report(error); }
        }
        return new EventSubscription(move((): void => {}));
    }

    publish(input: Shared<Input>): void {
        {
            using guard = this.result.lock();
            if (guard.value.released) return;
            guard.value.input = copy(input);
        }
        this.writer.value.exchange.value.changed.wake();
        for (const entry of this.replies.snapshot()) {
            if (entry.value.id.load() === 0) continue;
            try { this.watch(entry.value.handler(new IncomingMessage(new IncomingMessageHandle(copy(input))))); }
            catch (error) { this.report(error); }
        }
        this.replies.clear();
        input.value.finish();
    }

    inform(head: Head): void {
        for (const entry of this.information.snapshot()) {
            if (entry.value.id.load() !== 0) entry.value.handler(head.status, headersOf(head.headers));
        }
    }

    switchProtocol(input: Shared<Input>, wire: Connection): void {
        const duplex = upgraded(copy(wire));
        const bytes = input.value.rest();
        for (const entry of this.upgrades.snapshot()) {
            if (entry.value.id.load() === 0) continue;
            try {
                const message = new IncomingMessage(new IncomingMessageHandle(copy(input)));
                this.watch(entry.value.handler(move(message), copy(duplex), [...bytes]));
            } catch (error) { this.report(error); }
        }
        this.writer.value.exchange.value.end(false, true);
    }

    timeout(): void {
        for (const entry of this.timeouts.snapshot()) {
            if (entry.value.id.load() === 0) continue;
            try { this.watch(entry.value.handler()); }
            catch (error) { this.report(error); }
        }
    }

    abort(): void {
        this.releaseReply();
        if (this.writer.value.exchange.value.closed.load()) return;
        this.writer.value.exchange.value.reject(new Error("ECONNRESET: The request was aborted"));
        notify(this.aborted);
    }
}

class Notifications implements Observer {
    private readonly owner: Weak<Request>;

    constructor(owner: owned<Weak<Request>>) { this.owner = move(owner); }

    read(): void {
        const request = this.owner.upgrade();
        if (request !== null) request.value.writer.value.exchange.value.idle.touch();
    }

    inform(head: Head): void {
        const request = this.owner.upgrade();
        if (request !== null) request.value.inform(head);
    }

    ended(): void { throw new Error("ECONNRESET: socket hang up"); }
}

async function receive(owner: owned<Weak<Request>>, exchange: owned<Shared<Exchange>>, method: string): Task<void> {
    try {
        let wire = exchange.value.wire();
        while (wire === null) {
            if (exchange.value.closed.load()) return;
            await exchange.value.changed.next();
            wire = exchange.value.wire();
        }
        if (wire === null) return;
        const result = await readResponse(copy(wire), method, new Notifications(copy(owner)), null);
        const request = owner.upgrade();
        if (request === null || exchange.value.closed.load()) return;
        const { head, decoder } = move(result);
        const upgrade = decoder.upgraded();
        const input = new Shared<Input>(new Input(copy(exchange), move(head), move(decoder)));
        if (upgrade) request.value.switchProtocol(input, wire);
        else request.value.publish(input);
    } catch (error) {
        exchange.value.fail(error);
    }
}

export class ClientRequestHandle {
    readonly writer: Shared<Writer>;
    readonly request: Shared<Request>;

    constructor(writer: owned<Shared<Writer>>) {
        const request = new Shared<Request>(new Request(copy(writer)));
        const weak = request.weak();
        writer.value.exchange.value.timeout.active().add(move((): void => {
            const active = weak.upgrade();
            if (active !== null) active.value.timeout();
        }));
        const exchange = copy(writer.value.exchange);
        receive(request.weak(), move(exchange), writer.value.method);
        this.writer = move(writer);
        this.request = move(request);
    }

    lease(): Shared<Lease> {
        if (this.writer.value.exchange.value.lease === null) throw new Error("ERR_INVALID_STATE: Missing client agent");
        return copy(this.writer.value.exchange.value.lease);
    }
}

export async function response(request: owned<Shared<Request>>): Task<IncomingMessage> {
    {
        using guard = request.value.result.lock();
        if (guard.value.released) throw request.value.writer.value.exchange.value.failureOrClosed();
        guard.value.readers += 1;
    }
    try {
        while (true) {
            {
                using guard = request.value.result.lock();
                if (guard.value.input !== null) return new IncomingMessage(new IncomingMessageHandle(copy(guard.value.input)));
            }
            if (request.value.writer.value.exchange.value.closed.load()) {
                throw request.value.writer.value.exchange.value.failureOrClosed();
            }
            await request.value.writer.value.exchange.value.changed.next();
        }
    } finally {
        using guard = request.value.result.lock();
        guard.value.readers -= 1;
        if (guard.value.readers === 0 && guard.value.released) guard.value.input = null;
    }
}
