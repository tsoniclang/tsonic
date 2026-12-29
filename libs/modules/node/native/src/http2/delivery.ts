import { startsWith } from "common:text";
import { Rc } from "common:rc";
import { dispatch, emitError, Listeners } from "../events/transport";
import { HeaderSnapshot } from "../http/headers";
import { NativeEvent, nativeNext, eventFields, eventBytes, eventCode, eventKind, eventStream } from "./engine";
import { SessionPlatform, StreamPlatform, Fields, Registry, destroySession, openStream, reset } from "./handles";
import { acknowledge, remoteSettings, shutdown } from "./session";
import { received } from "./fields";
import { ServerHttp2Session } from "./sessions";
import { ServerHttp2Stream, headersFromNative } from "./streams";

function report(owner: SessionPlatform, registry: Rc<Registry>, stream: StreamPlatform | null, error: Error): void {
    try {
        emitError(registry.value.errors, error);
    } finally {
        if (stream === null) {
            destroySession(owner);
        } else {
            reset(stream, 2);
        }
    }
}

function monitor(
    owner: SessionPlatform,
    registry: Rc<Registry>,
    stream: StreamPlatform | null,
    task: owned<Task<void>>,
): void {
    const session = owner.clone();
    const listeners = registry.clone();
    const channel = stream.clone();
    dispatch(
        move(task),
        move((error: Error): void => {
            report(session, listeners, channel, error);
        }),
    );
}

export function accepted(owner: SessionPlatform, registry: Rc<Registry>): void {
    for (const entry of registry.value.sessions.snapshot()) {
        if (entry.value.id.load() === 0) {
            continue;
        }
        try {
            const work = entry.value.handler(new ServerHttp2Session(owner.clone()));
            monitor(owner, registry, null, move(work));
        } catch (error) {
            report(owner, registry, null, error);
        }
    }
}

function request(owner: SessionPlatform, id: uint32, headers: HeaderSnapshot): void {
    const server = owner.value.registry.clone();
    if (server === null) {
        throw new Error("ERR_HTTP2_SESSION_ERROR: Unsolicited stream");
    }
    const stream = openStream(owner, id, false, false);
    let claimed = false;
    for (const entry of server.value.streams.snapshot()) {
        if (entry.value.id.load() === 0) {
            continue;
        }
        claimed = true;
        try {
            const channel = new ServerHttp2Stream(stream.clone());
            const work = entry.value.handler(move(channel), headersFromNative(headers));
            monitor(owner, server, stream, move(work));
        } catch (error) {
            report(owner, server, stream, error);
        }
    }
    if (!claimed) {
        reset(stream, 0);
    }
}

function announce(list: Listeners<Fields>, fields: string[]): void {
    for (const entry of list.snapshot()) {
        if (entry.value.id.load() !== 0) {
            entry.value.handler(received(fields));
        }
    }
}

function headersReceived(owner: SessionPlatform, id: uint32, fields: string[]): void {
    const stream = owner.value.find(id);
    if (stream === null) {
        request(owner, id, received(fields));
        return;
    }
    if (stream.value.closed.load()) {
        return;
    }
    if (owner.value.registry !== null || stream.value.headers.load()) {
        announce(stream.value.trailers, fields);
        return;
    }
    for (let i: uint32 = 0; i < fields.len(); i += 2) {
        if (fields[i] === ":status" && fields[i + 1].startsWith("1")) {
            return;
        }
    }
    stream.value.headers.store(true);
    announce(stream.value.response, fields);
}

function settingsReceived(owner: SessionPlatform): void {
    owner.value.ready.store(true);
    owner.value.changed.wake();
    for (const entry of owner.value.settings.snapshot()) {
        if (entry.value.id.load() !== 0) {
            entry.value.handler(remoteSettings(owner));
        }
    }
}

function goaway(owner: SessionPlatform, last: uint32, code: uint32, bytes: uint8[]): void {
    for (const entry of owner.value.goaway.snapshot()) {
        if (entry.value.id.load() === 0) {
            continue;
        }
        let payload: uint8[] = [];
        for (const byte of bytes) {
            payload.push(byte);
        }
        entry.value.handler(code, last, move(payload));
    }
    if (code !== 0) {
        throw new Error(`ERR_HTTP2_SESSION_ERROR: Received GOAWAY with code ${code}`);
    }
    shutdown(owner);
}

function closed(owner: SessionPlatform, id: uint32, code: uint32): void {
    const stream = owner.value.forget(id);
    if (stream === null) {
        return;
    }
    stream.value.finishCode(code);
    if (owner.value.closing.load()) {
        owner.value.output.wake();
    }
}

function receiveData(owner: SessionPlatform, id: uint32, bytes: owned<uint8[]>): void {
    const stream = owner.value.find(id);
    if (stream === null || stream.value.closed.load()) {
        return;
    }
    stream.value.deadline.touch();
    {
        let guard = stream.value.input.lock();
        guard.value.push(move(bytes));
    }
    stream.value.changed.wake();
}

function progress(owner: SessionPlatform, id: uint32, kind: uint32): void {
    const stream = owner.value.find(id);
    if (stream === null) {
        return;
    }
    stream.value.deadline.touch();
    if (kind === 2) {
        stream.value.eof.store(true);
    }
    if (kind === 7) {
        stream.value.open.store(true);
    }
    if (kind === 10) {
        stream.value.writing.store(false);
    }
    stream.value.changed.wake();
}

function deliver(owner: SessionPlatform, event: NativeEvent): void {
    const id = eventStream(event);
    const kind = eventKind(event);
    if (kind === 0) {
        receiveData(owner, id, eventBytes(event));
    } else if (kind === 1) {
        headersReceived(owner, id, eventFields(event));
    } else if (kind === 3) {
        closed(owner, id, eventCode(event));
    } else if (kind === 4) {
        settingsReceived(owner);
    } else if (kind === 5) {
        acknowledge(owner, eventBytes(event));
    } else if (kind === 6) {
        goaway(owner, id, eventCode(event), eventBytes(event));
    } else if (kind === 8) {
        throw new Error("ERR_HTTP2_SESSION_ERROR: Invalid HTTP/2 peer");
    } else if (kind === 9) {
        owner.value.sent.store(true);
    } else {
        progress(owner, id, kind);
    }
}

export function drain(owner: SessionPlatform): void {
    while (!owner.value.closed.load()) {
        const event = nativeNext(owner.value.engine);
        if (event === null) {
            return;
        }
        deliver(owner, event);
    }
}
