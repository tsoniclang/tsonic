import { isEmpty } from "common:text";
import { AsyncSequence } from "lang:sequences";
import type { IncomingMessage as NodeIncomingMessage } from "http";
import { EventSubscription } from "../events";
import type { ReadableSource, StreamCompletion } from "../stream/contracts";
import { StreamReader } from "../stream/platform";
import { Headers } from "./headers";
import {
    IncomingMessageHandle,
    readIncomingFields,
    headerNames,
    headerValues,
    destroyIncoming,
    finishedMessage,
    onMessageAborted,
    onMessageTimeout,
    onMessageError,
    onMessageClose,
} from "./handles";

function readHeaders(native: NodeIncomingMessage, trailers: boolean): Headers {
    let result = new Headers();
    const names = headerNames(native, trailers);
    for (const name of names) {
        const values = headerValues(native, trailers, name);
        result.setValues(name, values);
    }
    return move(result);
}

async function* messageValues(
    handle: owned<IncomingMessageHandle>,
    reader: owned<StreamReader>,
): AsyncSequence<uint8[]> {
    let complete = false;
    try {
        while (true) {
            const chunk = await reader.read();
            if (chunk === null) {
                complete = true;
                return;
            }
            yield move(chunk);
        }
    } finally {
        if (!complete) {
            destroyIncoming(handle.native());
        }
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
    private readonly reader: StreamReader;

    constructor(handle: owned<IncomingMessageHandle>) {
        this.handle = move(handle);
        const native = this.handle.native();
        this.reader = this.handle.reader.clone();
        const fields = readIncomingFields(native);
        this.method = fields.method;
        this.url = fields.url;
        this.statusCode = fields.statusCode;
        this.statusMessage = fields.statusMessage;
        this.httpVersion = fields.httpVersion;
        this.headers = readHeaders(native, false);
    }

    trailers(): Headers {
        return readHeaders(this.handle.native(), true);
    }
    complete(): boolean {
        return readIncomingFields(this.handle.native()).complete;
    }
    aborted(): boolean {
        return readIncomingFields(this.handle.native()).aborted;
    }

    read(): Task<uint8[] | null> {
        return this.reader.read();
    }

    async readText(): Task<string | null> {
        const handle = this.handle.clone();
        const reader = this.reader.clone();
        const chunk = await reader.read();
        if (chunk === null) {
            const tail = handle.decodeEnd();
            if (tail.isEmpty()) {
                return null;
            }
            return tail;
        }
        return handle.decodeWrite(chunk);
    }

    close(): void {
        destroyIncoming(this.handle.native());
    }
    setTimeout(milliseconds: uint32): void {
        this.handle.native().setTimeout(float64(milliseconds));
    }

    onAborted(handler: owned<() => void>): origins<EventSubscription, handler> {
        const callback = move(handler);
        const remove = onMessageAborted(this.handle.native(), move(callback));
        return new EventSubscription(move(remove));
    }

    onTimeout(handler: owned<() => void>): origins<EventSubscription, handler> {
        const callback = move(handler);
        const remove = onMessageTimeout(this.handle.native(), move(callback));
        return new EventSubscription(move(remove));
    }

    onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler> {
        const callback = move(handler);
        const remove = onMessageError(this.handle.native(), move(callback));
        return new EventSubscription(move(remove));
    }

    onClose(handler: owned<() => void>): origins<EventSubscription, handler> {
        const callback = move(handler);
        const remove = onMessageClose(this.handle.native(), move(callback));
        return new EventSubscription(move(remove));
    }

    values(): AsyncSequence<uint8[]> {
        const handle = this.handle.clone();
        return messageValues(move(handle), this.reader.clone());
    }

    async finished(): Task<void> {
        const handle = this.handle.clone();
        await finishedMessage(handle.native());
    }
}
