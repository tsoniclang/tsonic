import { Mutex } from "common:mutex";
import { Rc } from "common:rc";
import { AsyncSequence } from "lang:sequences";

import {
    Http2StreamCore,
    respond,
    additionalHeaders,
    sendTrailers,
    subscribeStreamResponse,
    subscribeStreamTrailers,
    subscribeStreamWantTrailers,
    subscribeStreamTimeout,
    subscribeStreamError,
    subscribeStreamClose,
} from "./channel";
import { EventSubscription } from "../events";
import { Headers, HeaderSnapshot } from "../http/headers";
import type { ReadableSource, StreamCompletion, StreamStage, WritableSink } from "../stream/contracts";
import { StreamPlatform } from "./handles";
import { Wake } from "common:tasks/completion";
import { chooseError, wakeAll, WaitTicket } from "../stream/state";
import { snapshotHeaders } from "./headers";
import { StreamResponseState } from "./state";

export function headersFromNative(native: HeaderSnapshot): Headers {
    let result = new Headers();
    for (let i: uint32 = 0; i < native.names.len(); i += 1) {
        result.setValues(native.names[i], native.values[i]);
    }
    return move(result);
}

function submitTrailers(native: StreamPlatform, headers: Headers): void {
    const snapshot = snapshotHeaders(headers);
    sendTrailers(native, snapshot.names, snapshot.values);
}

function subscribeTrailers(
    native: StreamPlatform,
    handler: owned<(headers: owned<Headers>) => void>,
): origins<EventSubscription, handler> {
    const callback = move(handler);
    const sink = move((nativeHeaders: owned<HeaderSnapshot>): void => {
        const headers = headersFromNative(nativeHeaders);
        callback(move(headers));
    });
    return subscribeStreamTrailers(native, move(sink));
}

function deliverResponse(state: Rc<Mutex<StreamResponseState>>, nativeHeaders: owned<HeaderSnapshot>): void {
    let wakes: Wake[] = [];
    {
        let guard = state.value.lock();
        guard.value.headers = move(nativeHeaders);
        wakes = guard.value.waiters.drain();
    }
    wakeAll(move(wakes));
}

function failResponseHeaders(state: Rc<Mutex<StreamResponseState>>, message: string): void {
    let wakes: Wake[] = [];
    {
        let guard = state.value.lock();
        if (guard.value.headers === null) {
            const failure = chooseError(guard.value.failure, message);
            guard.value.failure = failure;
            wakes = guard.value.waiters.drain();
        }
    }
    wakeAll(move(wakes));
}

export class ServerHttp2Stream implements ReadableSource, WritableSink, StreamStage, StreamCompletion {
    private readonly handle: StreamPlatform;
    private readonly core: Http2StreamCore;

    constructor(handle: owned<StreamPlatform>) {
        this.handle = move(handle);
        this.core = new Http2StreamCore(this.handle);
    }

    respond(headers: Headers, endStream: boolean, waitForTrailers: boolean): void {
        const snapshot = snapshotHeaders(headers);
        respond(this.handle, snapshot.names, snapshot.values, endStream, waitForTrailers);
    }

    respond(headers: Headers, endStream: boolean): void {
        const snapshot = snapshotHeaders(headers);
        respond(this.handle, snapshot.names, snapshot.values, endStream, null);
    }

    respond(headers: Headers): void {
        const snapshot = snapshotHeaders(headers);
        respond(this.handle, snapshot.names, snapshot.values, false, null);
    }

    additionalHeaders(headers: Headers): void {
        const snapshot = snapshotHeaders(headers);
        additionalHeaders(this.handle, snapshot.names, snapshot.values);
    }

    sendTrailers(headers: Headers): void {
        submitTrailers(this.handle, headers);
    }

    onWantTrailers(handler: owned<() => void>): origins<EventSubscription, handler> {
        return subscribeStreamWantTrailers(this.handle, move(handler));
    }

    read(): Task<uint8[] | null> {
        return this.core.read();
    }
    readText(): Task<string | null> {
        return this.core.readText();
    }
    write(data: owned<uint8[]>): Task<void> {
        return this.core.write(move(data));
    }
    write(data: string): Task<void> {
        return this.core.writeText(data);
    }
    end(): Task<void> {
        return this.core.end();
    }
    end(data: string): Task<void> {
        return this.core.endText(data);
    }
    end(data: owned<uint8[]>): Task<void> {
        return this.core.endBytes(move(data));
    }
    close(): void {
        this.core.close();
    }
    closeWithCode(code: uint32): void {
        this.core.closeWithCode(code);
    }
    id(): uint32 {
        return this.core.id();
    }
    closed(): boolean {
        return this.core.closed();
    }
    destroyed(): boolean {
        return this.core.destroyed();
    }
    setTimeout(milliseconds: uint32): void {
        this.core.setTimeout(milliseconds);
    }

    onTrailers(handler: owned<(headers: owned<Headers>) => void>): origins<EventSubscription, handler> {
        return subscribeTrailers(this.handle, move(handler));
    }

    onTimeout(handler: owned<() => void>): origins<EventSubscription, handler> {
        return subscribeStreamTimeout(this.handle, move(handler));
    }

    onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler> {
        return subscribeStreamError(this.handle, move(handler));
    }

    onClose(handler: owned<() => void>): origins<EventSubscription, handler> {
        return subscribeStreamClose(this.handle, move(handler));
    }

    values(): AsyncSequence<uint8[]> {
        return this.core.values();
    }
    finished(): Task<void> {
        return this.core.finished();
    }
}

export class ClientHttp2Stream implements ReadableSource, WritableSink, StreamStage, StreamCompletion {
    private readonly handle: StreamPlatform;
    private readonly core: Http2StreamCore;
    private readonly response: Rc<Mutex<StreamResponseState>>;

    constructor(handle: owned<StreamPlatform>) {
        this.handle = move(handle);
        this.core = new Http2StreamCore(this.handle);
        this.response = new Rc<Mutex<StreamResponseState>>(new Mutex<StreamResponseState>(new StreamResponseState()));
        const arrived = this.response.clone();
        subscribeStreamResponse(
            this.handle,
            move((nativeHeaders: owned<HeaderSnapshot>): void => {
                deliverResponse(arrived.clone(), move(nativeHeaders));
            }),
        );
        const failed = this.response.clone();
        subscribeStreamError(
            this.handle,
            move((error: Error): void => {
                failResponseHeaders(failed.clone(), error.message.clone());
            }),
        );
        const closed = this.response.clone();
        subscribeStreamClose(
            this.handle,
            move((): void => {
                failResponseHeaders(closed.clone(), "ERR_STREAM_PREMATURE_CLOSE: Premature close");
            }),
        );
    }

    async responseHeaders(): Task<Headers> {
        const state = this.response.clone();
        while (true) {
            let ticket: WaitTicket;
            {
                let guard = state.value.lock();
                const headers: borrow<HeaderSnapshot | null> = guard.value.headers;
                if (headers !== null) {
                    return headersFromNative(headers);
                }
                const failure = guard.value.failure;
                if (failure !== null) {
                    throw new Error(failure);
                }
                ticket = guard.value.waiters.add();
            }
            try {
                await ticket.wake.wait();
            } finally {
                let guard = state.value.lock();
                guard.value.waiters.remove(ticket.id);
            }
        }
    }

    sendTrailers(headers: Headers): void {
        submitTrailers(this.handle, headers);
    }

    onWantTrailers(handler: owned<() => void>): origins<EventSubscription, handler> {
        return subscribeStreamWantTrailers(this.handle, move(handler));
    }

    read(): Task<uint8[] | null> {
        return this.core.read();
    }
    readText(): Task<string | null> {
        return this.core.readText();
    }
    write(data: owned<uint8[]>): Task<void> {
        return this.core.write(move(data));
    }
    write(data: string): Task<void> {
        return this.core.writeText(data);
    }
    end(): Task<void> {
        return this.core.end();
    }
    end(data: string): Task<void> {
        return this.core.endText(data);
    }
    end(data: owned<uint8[]>): Task<void> {
        return this.core.endBytes(move(data));
    }
    close(): void {
        this.core.close();
    }
    closeWithCode(code: uint32): void {
        this.core.closeWithCode(code);
    }
    id(): uint32 {
        return this.core.id();
    }
    closed(): boolean {
        return this.core.closed();
    }
    destroyed(): boolean {
        return this.core.destroyed();
    }
    setTimeout(milliseconds: uint32): void {
        this.core.setTimeout(milliseconds);
    }

    onTrailers(handler: owned<(headers: owned<Headers>) => void>): origins<EventSubscription, handler> {
        return subscribeTrailers(this.handle, move(handler));
    }

    onTimeout(handler: owned<() => void>): origins<EventSubscription, handler> {
        return subscribeStreamTimeout(this.handle, move(handler));
    }

    onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler> {
        return subscribeStreamError(this.handle, move(handler));
    }

    onClose(handler: owned<() => void>): origins<EventSubscription, handler> {
        return subscribeStreamClose(this.handle, move(handler));
    }

    values(): AsyncSequence<uint8[]> {
        return this.core.values();
    }
    finished(): Task<void> {
        return this.core.finished();
    }
}
