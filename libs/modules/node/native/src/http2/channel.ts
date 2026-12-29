import { isEmpty, parseUint32, toBytes } from "common:text";
import { AsyncSequence } from "lang:sequences";
import { EventSubscription } from "../events";
import { busyReadMessage, prematureCloseMessage, writeAfterEndMessage } from "../stream/state";
import { nativeHeaders, nativeData } from "./engine";
import { Block } from "./fields";
import { StreamPlatform, Notify, Fields, Failure, reset, notify } from "./handles";

function checkOpen(stream: StreamPlatform): void {
    stream.value.check();
    if (stream.value.closed.load()) {
        throw new Error(prematureCloseMessage());
    }
}

function outgoing(stream: StreamPlatform, block: Block, end: boolean): void {
    checkOpen(stream);
    const owner = stream.value.owner();
    nativeHeaders(owner.value.engine, int32(stream.value.id), block.fields, end, false);
    owner.value.output.wake();
}

function status(block: Block): uint32 {
    const code = parseUint32(block.status) ?? 0;
    if (code < 100 || code > 599) {
        throw new Error("ERR_HTTP2_STATUS_INVALID: Invalid status code " + block.status);
    }
    return code;
}

export function respond(
    stream: StreamPlatform,
    names: string[],
    values: string[][],
    end: boolean,
    trailers: boolean | null,
): void {
    if (stream.value.headers.load()) {
        throw new Error("ERR_HTTP2_HEADERS_SENT: Already sent a response");
    }
    const block = new Block(names, values, null, false);
    const code = status(block);
    if (code < 200) {
        throw new Error("ERR_HTTP2_INFO_STATUS_NOT_ALLOWED: Informational status in response");
    }
    const wait = trailers ?? false;
    const done = end || code === 204 || code === 205 || code === 304;
    outgoing(stream, block, done && !wait);
    stream.value.headers.store(true);
    stream.value.waitTrailers.store(wait);
    stream.value.ended.store(done && !wait);
}

export function additionalHeaders(stream: StreamPlatform, names: string[], values: string[][]): void {
    if (stream.value.headers.load()) {
        throw new Error("ERR_HTTP2_HEADERS_AFTER_RESPOND: Already sent a response");
    }
    const block = new Block(names, values, null, false);
    const code = status(block);
    if (code === 101 || code >= 200) {
        throw new Error("ERR_HTTP2_INVALID_INFO_STATUS: Expected informational status");
    }
    outgoing(stream, block, false);
}

export function sendTrailers(stream: StreamPlatform, names: string[], values: string[][]): void {
    if (!stream.value.wants.load()) {
        throw new Error("ERR_HTTP2_TRAILERS_NOT_READY: Trailers are not ready");
    }
    const block = new Block(names, values, null, true);
    outgoing(stream, block, true);
    stream.value.wants.store(false);
}

function take(stream: StreamPlatform): uint8[] | null {
    let guard = stream.value.input.lock();
    if (guard.value.isEmpty()) {
        return null;
    }
    return guard.value.take();
}

async function read(stream: owned<StreamPlatform>): Task<uint8[] | null> {
    if (stream.value.reading.load()) {
        throw new Error(busyReadMessage());
    }
    stream.value.reading.store(true);
    try {
        while (true) {
            stream.value.check();
            const bytes = take(stream);
            if (bytes !== null) {
                stream.value.credit(bytes.len());
                return move(bytes);
            }
            if (stream.value.eof.load()) {
                return null;
            }
            checkOpen(stream);
            await stream.value.changed.next();
        }
    } finally {
        stream.value.reading.store(false);
    }
}

async function readText(stream: owned<StreamPlatform>): Task<string | null> {
    const bytes = await read(stream.clone());
    let guard = stream.value.decoder.lock();
    if (bytes !== null) {
        return guard.value.write(bytes);
    }
    const tail = guard.value.end();
    if (tail.isEmpty()) {
        return null;
    }
    return tail;
}

async function* chunks(stream: owned<StreamPlatform>): AsyncSequence<uint8[]> {
    let done = false;
    try {
        while (true) {
            const bytes = await read(stream.clone());
            if (bytes === null) {
                done = true;
                return;
            }
            yield move(bytes);
        }
    } finally {
        if (!done) {
            reset(stream, 8);
        }
    }
}

async function finished(stream: owned<StreamPlatform>): Task<void> {
    while (!stream.value.closed.load()) {
        await stream.value.changed.next();
    }
    stream.value.check();
}

function trailing(stream: StreamPlatform): void {
    stream.value.wants.store(true);
    if (!notify(stream.value.want)) {
        sendTrailers(stream, [], []);
    }
}

async function write(stream: owned<StreamPlatform>, data: owned<uint8[]>, last: boolean): Task<void> {
    const ticket = stream.value.turns.join();
    try {
        const wait = stream.value.turns.wait(ticket);
        if (wait !== null) {
            await move(wait);
        }
        if (stream.value.ended.load()) {
            if (last && data.len() === 0) {
                return;
            }
            throw new Error(writeAfterEndMessage());
        }
        checkOpen(stream);
        const live = stream.value.owner();
        if (live.value.registry !== null && !stream.value.headers.load()) {
            respond(stream, [], [], false, null);
        }
        while (!stream.value.open.load() || stream.value.writing.load()) {
            checkOpen(stream);
            await stream.value.changed.next();
        }
        checkOpen(stream);
        const trailer = last && stream.value.waitTrailers.load();
        nativeData(live.value.engine, stream.value.id, move(data), last && !trailer);
        stream.value.writing.store(true);
        if (last) {
            stream.value.ended.store(true);
        }
        live.value.output.wake();
        while (stream.value.writing.load()) {
            checkOpen(stream);
            await stream.value.changed.next();
        }
        stream.value.check();
        if (trailer) {
            trailing(stream);
        }
    } finally {
        stream.value.turns.leave(ticket);
    }
}

export class Http2StreamCore {
    private readonly stream: StreamPlatform;

    constructor(stream: StreamPlatform) {
        this.stream = stream.clone();
    }

    read(): Task<uint8[] | null> {
        return read(this.stream.clone());
    }
    readText(): Task<string | null> {
        return readText(this.stream.clone());
    }
    write(data: owned<uint8[]>): Task<void> {
        return write(this.stream.clone(), move(data), false);
    }
    writeText(text: string): Task<void> {
        return write(this.stream.clone(), text.toBytes(), false);
    }
    end(): Task<void> {
        return write(this.stream.clone(), [], true);
    }
    endText(text: string): Task<void> {
        return write(this.stream.clone(), text.toBytes(), true);
    }
    endBytes(data: owned<uint8[]>): Task<void> {
        return write(this.stream.clone(), move(data), true);
    }
    close(): void {
        reset(this.stream, 0);
    }
    closeWithCode(code: uint32): void {
        reset(this.stream, code);
    }
    id(): uint32 {
        return this.stream.value.id;
    }
    closed(): boolean {
        return this.stream.value.closed.load();
    }
    destroyed(): boolean {
        return this.stream.value.closed.load();
    }
    values(): AsyncSequence<uint8[]> {
        return chunks(this.stream.clone());
    }
    finished(): Task<void> {
        return finished(this.stream.clone());
    }

    setTimeout(milliseconds: uint32): void {
        const weak = this.stream.downgrade();
        this.stream.value.deadline.set(
            milliseconds,
            move((): void => {
                const live = weak.upgrade();
                if (live !== null && !live.value.closed.load()) {
                    notify(live.value.timeouts);
                }
            }),
        );
    }
}

export function subscribeStreamResponse(stream: StreamPlatform, sink: owned<Fields>): origins<EventSubscription, sink> {
    return stream.value.response.add(move(sink));
}

export function subscribeStreamTrailers(stream: StreamPlatform, sink: owned<Fields>): origins<EventSubscription, sink> {
    return stream.value.trailers.add(move(sink));
}

export function subscribeStreamWantTrailers(
    stream: StreamPlatform,
    sink: owned<Notify>,
): origins<EventSubscription, sink> {
    return stream.value.want.add(move(sink));
}

export function subscribeStreamTimeout(stream: StreamPlatform, sink: owned<Notify>): origins<EventSubscription, sink> {
    return stream.value.timeouts.add(move(sink));
}

export function subscribeStreamError(stream: StreamPlatform, sink: owned<Failure>): origins<EventSubscription, sink> {
    return stream.value.errors.add(move(sink));
}

export function subscribeStreamClose(stream: StreamPlatform, sink: owned<Notify>): origins<EventSubscription, sink> {
    return stream.value.close.add(move(sink));
}
