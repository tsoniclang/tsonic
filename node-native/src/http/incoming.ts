import { AsyncSequence } from "lang:sequences";
import type { ReadableSource, StreamCompletion } from "../stream/contracts";
import { valuesOf } from "../stream/values";
import { EventSubscription } from "../events";
import { Headers } from "./headers";
import { IncomingMessageHandle, Input, headersOf, report, premature, setIdle } from "./handles";

async function read(input: owned<Shared<Input>>): Task<uint8[] | null> {
    const number = input.value.readers.join();
    try {
        const wait = input.value.readers.wait(number);
        if (wait !== null) await move(wait);
        const wire = input.value.exchange.value.wire();
        while (true) {
            let part: uint8[] | null = null;
            {
                using guard = input.value.body.lock();
                if (!guard.value.done()) part = guard.value.read();
            }
            input.value.finish();
            if (part !== null || input.value.done()) return move(part);
            if (wire === null || input.value.exchange.value.closed.load()) throw premature();
            const bytes = await wire.read(16384);
            input.value.exchange.value.idle.touch();
            using guard = input.value.body.lock();
            if (bytes === null) guard.value.end();
            else guard.value.put(move(bytes));
        }
    } catch (error) {
        const exchange = copy(input.value.exchange);
        if (exchange.value.lease === null && error.message.startsWith("HPE_")) exchange.value.reject(error);
        else input.value.abort();
        report(input.value.errors, error);
        throw move(error);
    } finally {
        input.value.readers.leave(number);
    }
}

export class IncomingMessage implements ReadableSource, StreamCompletion {
    readonly method: string | null;
    readonly url: string | null;
    readonly statusCode: uint32 | null;
    readonly statusMessage: string | null;
    readonly httpVersion: string;
    readonly headers: Headers;
    private readonly handle: IncomingMessageHandle;

    constructor(handle: owned<IncomingMessageHandle>) {
        const response = handle.input.value.head.status !== 0;
        this.method = response ? null : handle.input.value.head.method;
        this.url = response ? null : handle.input.value.head.target;
        this.statusCode = response ? handle.input.value.head.status : null;
        this.statusMessage = response ? handle.input.value.head.reason : null;
        this.httpVersion = handle.input.value.head.version === "HTTP/1.1" ? "1.1" : "1.0";
        this.headers = headersOf(handle.input.value.head.headers);
        this.handle = move(handle);
    }

    trailers(): Headers {
        using guard = this.handle.input.value.body.lock();
        return headersOf(guard.value.trailers());
    }

    complete(): boolean { return this.handle.input.value.done(); }
    aborted(): boolean { return !this.complete() && this.handle.input.value.exchange.value.closed.load(); }
    read(): Task<uint8[] | null> { return read(copy(this.handle.input)); }

    async readText(): Task<string | null> {
        const input = copy(this.handle.input);
        const bytes = await read(copy(input));
        using guard = input.value.text.lock();
        if (bytes !== null) return guard.value.write(bytes);
        const tail = guard.value.end();
        return tail.isEmpty ? null : tail;
    }

    close(): void { this.handle.input.value.abort(); }
    setTimeout(milliseconds: uint32): void { setIdle(this.handle.input.value.exchange, milliseconds); }

    onAborted(handler: owned<() => void>): origins<EventSubscription, handler> {
        return this.handle.input.value.aborted.active().add(move(handler));
    }

    onTimeout(handler: owned<() => void>): origins<EventSubscription, handler> {
        return this.handle.input.value.exchange.value.timeout.active().add(move(handler));
    }

    onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler> {
        return this.handle.input.value.errors.active().add(move(handler));
    }

    onClose(handler: owned<() => void>): origins<EventSubscription, handler> {
        return this.handle.input.value.closed.active().add(move(handler));
    }

    values(): AsyncSequence<uint8[]> { return valuesOf(new IncomingMessage(copy(this.handle))); }

    async finished(): Task<void> {
        const input = copy(this.handle.input);
        while (!input.value.done()) {
            if (input.value.exchange.value.closed.load()) throw input.value.exchange.value.failureOrClosed();
            await input.value.exchange.value.changed.next();
        }
    }
}
