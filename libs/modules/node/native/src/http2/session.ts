import { Rc } from "common:rc";
import { EventSubscription } from "../events";
import { NativeSession, nativeSubmit, nativeSettings, nativeHeaders, nativeGoaway, nativePing } from "./engine";
import { Block } from "./fields";
import { SessionPlatform, StreamPlatform, Ping, openStream, Changed, Goaway, Notify, Failure } from "./handles";
import { SettingsSnapshot } from "./options";

type RequestFlags = {
    endStream: boolean | null;
    exclusive: boolean | null;
    waitForTrailers: boolean | null;
};

function setting(pairs: mut<uint32[]>, id: uint32, value: uint32 | null): void {
    if (value !== null) {
        pairs.push(id);
        pairs.push(value);
    }
}

export function startEngine(server: boolean, maximum: uint32, settings: SettingsSnapshot | null): NativeSession {
    let fields: uint32[] = [];
    let limit: uint32 = 65535;
    if (settings !== null) {
        setting(fields, 1, settings.headerTableSize);
        if (settings.enablePush !== null) {
            setting(fields, 2, settings.enablePush ? uint32(1) : uint32(0));
        }
        setting(fields, 3, settings.maxConcurrentStreams);
        setting(fields, 4, settings.initialWindowSize);
        setting(fields, 5, settings.maxFrameSize);
        setting(fields, 6, settings.maxHeaderListSize);
        limit = settings.maxHeaderListSize ?? limit;
    }
    const engine = new NativeSession(server, maximum, limit);
    nativeSubmit(engine, fields);
    return move(engine);
}

function settings(owner: SessionPlatform, peer: boolean): SettingsSnapshot {
    const values = nativeSettings(owner.value.engine, peer);
    return {
        headerTableSize: values[0],
        enablePush: values[1] !== 0,
        maxConcurrentStreams: values[2],
        initialWindowSize: values[3],
        maxFrameSize: values[4],
        maxHeaderListSize: values[5],
    };
}

export function localSettings(owner: SessionPlatform): SettingsSnapshot {
    return settings(owner, false);
}
export function remoteSettings(owner: SessionPlatform): SettingsSnapshot {
    return settings(owner, true);
}

export function requestStream(
    owner: SessionPlatform,
    names: string[],
    values: string[][],
    flags: RequestFlags,
): StreamPlatform {
    if (owner.value.closed.load() || owner.value.closing.load()) {
        throw new Error("ERR_HTTP2_GOAWAY_SESSION: Cannot open a new stream after GOAWAY");
    }
    const block = new Block(names, values, owner, false);
    const empty = block.method === "GET" || block.method === "HEAD" || block.method === "DELETE";
    const end = flags.endStream ?? empty;
    const trailers = flags.waitForTrailers ?? false;
    const id = nativeHeaders(owner.value.engine, -1, block.fields, end && !trailers, flags.exclusive ?? false);
    const stream = openStream(owner, id, end && !trailers, trailers);
    owner.value.output.wake();
    return move(stream);
}

function cancelled(): string {
    return "ERR_HTTP2_PING_CANCEL: Ping cancelled";
}

async function ping(owner: owned<SessionPlatform>, payload: owned<uint8[]>): Task<void> {
    if (owner.value.closing.load() || owner.value.closed.load()) {
        throw new Error(cancelled());
    }
    const item = new Rc<Ping>(new Ping(move(payload)));
    {
        let guard = owner.value.pings.lock();
        if (guard.value.len() >= 10) {
            throw new Error(cancelled());
        }
        nativePing(owner.value.engine, item.value.payload);
        guard.value.push(item.clone());
    }
    owner.value.output.wake();
    while (!item.value.done.load()) {
        if (owner.value.closed.load()) {
            throw new Error(cancelled());
        }
        await owner.value.changed.next();
    }
}

export function sendPing(owner: SessionPlatform, payload: owned<uint8[] | null>): Task<void> {
    if (payload === null) {
        return ping(owner.clone(), [0, 0, 0, 0, 0, 0, 0, 0]);
    }
    return ping(owner.clone(), move(payload));
}

export function acknowledge(owner: SessionPlatform, bytes: uint8[]): void {
    let guard = owner.value.pings.lock();
    for (let i: uint32 = 0; i < guard.value.len(); i += 1) {
        if (guard.value[i].value.matches(bytes)) {
            const item = guard.value.remove(i);
            item.value.done.store(true);
            owner.value.changed.wake();
            return;
        }
    }
}

export function shutdown(owner: SessionPlatform): void {
    if (owner.value.closing.load() || owner.value.closed.load()) {
        return;
    }
    owner.value.closing.store(true);
    nativeGoaway(owner.value.engine);
    owner.value.output.wake();
}

async function finish(owner: owned<SessionPlatform>): Task<void> {
    if (owner.value.closed.load()) {
        return;
    }
    shutdown(owner);
    while (!owner.value.closed.load()) {
        await owner.value.changed.next();
    }
    owner.value.check();
}

export function closeSession(owner: SessionPlatform): Task<void> {
    return finish(owner.clone());
}

export function subscribeSessionSettings(
    owner: SessionPlatform,
    sink: owned<Changed>,
): origins<EventSubscription, sink> {
    return owner.value.settings.add(move(sink));
}

export function subscribeSessionGoaway(owner: SessionPlatform, sink: owned<Goaway>): origins<EventSubscription, sink> {
    return owner.value.goaway.add(move(sink));
}

export function subscribeSessionTimeout(owner: SessionPlatform, sink: owned<Notify>): origins<EventSubscription, sink> {
    return owner.value.timeouts.add(move(sink));
}

export function subscribeSessionError(owner: SessionPlatform, sink: owned<Failure>): origins<EventSubscription, sink> {
    return owner.value.errors.add(move(sink));
}

export function subscribeSessionClose(owner: SessionPlatform, sink: owned<Notify>): origins<EventSubscription, sink> {
    return owner.value.close.add(move(sink));
}
