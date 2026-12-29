import { Atomic } from "common:atomic";
import { Map } from "common:collections";
import { Mutex } from "common:mutex";
import { replace } from "common:ownership";
import { Rc, Weak } from "common:rc";
import { Listeners, emitError } from "../events/transport";
import { Deadline } from "../http/deadline";
import { HeaderSnapshot, Headers } from "../http/headers";
import { SocketHandle } from "../net/socket";
import { Turns } from "common:network/turns";
import { ByteQueue, prematureCloseMessage } from "../stream/state";
import { Waiters } from "../streams/wait";
import { StringDecoder } from "../string_decoder";
import { NativeSession, nativeConsume, nativeReset } from "./engine";
import type { SettingsSnapshot } from "./options";
import type { ServerHttp2Session } from "./sessions";
import type { ServerHttp2Stream } from "./streams";

export type SessionPlatform = Rc<Session>;
export type StreamPlatform = Rc<Stream>;
export type Accept = (session: owned<ServerHttp2Session>) => Task<void>;
export type Request = (stream: owned<ServerHttp2Stream>, headers: owned<Headers>) => Task<void>;
export type Notify = () => void;
export type Failure = (error: Error) => void;
export type Goaway = (code: uint32, last: uint32, bytes: owned<uint8[]>) => void;
export type Fields = (headers: owned<HeaderSnapshot>) => void;
export type Changed = (settings: SettingsSnapshot) => void;

export function notify(list: Listeners<Notify>): boolean {
    let any = false;
    for (const item of list.snapshot()) {
        if (item.value.id.load() === 0) {
            continue;
        }
        any = true;
        item.value.handler();
    }
    return any;
}

export class Registry {
    readonly sessions: Listeners<Accept>;
    readonly streams: Listeners<Request>;
    readonly failures: Listeners<Failure>;
    readonly timeouts: Listeners<Notify>;
    readonly errors: Listeners<Failure>;
    readonly delay: Atomic<uint32>;
    readonly settings: SettingsSnapshot | null;
    readonly maximum: uint32;

    constructor(errors: Listeners<Failure>, settings: owned<SettingsSnapshot | null>, maximum: uint32) {
        this.errors = errors.clone();
        this.sessions = new Listeners<Accept>();
        this.streams = new Listeners<Request>();
        this.failures = new Listeners<Failure>();
        this.timeouts = new Listeners<Notify>();
        this.delay = new Atomic<uint32>(0);
        this.settings = move(settings);
        this.maximum = maximum;
    }
}

export class Ping {
    readonly payload: uint8[];
    readonly done: Atomic<boolean>;

    constructor(payload: owned<uint8[]>) {
        this.payload = move(payload);
        this.done = new Atomic<boolean>(false);
    }

    matches(bytes: uint8[]): boolean {
        if (bytes.len() !== this.payload.len()) {
            return false;
        }
        for (let i: uint32 = 0; i < bytes.len(); i += 1) {
            if (bytes[i] !== this.payload[i]) {
                return false;
            }
        }
        return true;
    }
}

export class Session {
    readonly socket: SocketHandle;
    readonly engine: NativeSession;
    readonly registry: Rc<Registry> | null;
    readonly authority: string;
    readonly active: Mutex<Map<uint32, StreamPlatform>>;
    readonly pings: Mutex<Rc<Ping>[]>;
    readonly ready: Atomic<boolean>;
    readonly closing: Atomic<boolean>;
    readonly sent: Atomic<boolean>;
    readonly closed: Atomic<boolean>;
    readonly output: Waiters;
    readonly changed: Waiters;
    readonly settings: Listeners<Changed>;
    readonly goaway: Listeners<Goaway>;
    readonly timeouts: Listeners<Notify>;
    readonly errors: Listeners<Failure>;
    readonly close: Listeners<Notify>;
    readonly deadline: Deadline;
    readonly failure: Mutex<string | null>;

    constructor(
        socket: owned<SocketHandle>,
        engine: NativeSession,
        registry: owned<Rc<Registry> | null>,
        authority: string,
    ) {
        this.socket = move(socket);
        this.engine = engine.clone();
        this.registry = move(registry);
        this.authority = authority;
        this.active = new Mutex<Map<uint32, StreamPlatform>>(new Map<uint32, StreamPlatform>());
        this.pings = new Mutex<Rc<Ping>[]>([]);
        this.ready = new Atomic<boolean>(false);
        this.closing = new Atomic<boolean>(false);
        this.sent = new Atomic<boolean>(false);
        this.closed = new Atomic<boolean>(false);
        this.output = new Waiters();
        this.changed = new Waiters();
        this.settings = new Listeners<Changed>();
        this.goaway = new Listeners<Goaway>();
        this.timeouts = new Listeners<Notify>();
        this.errors = new Listeners<Failure>();
        this.close = new Listeners<Notify>();
        this.deadline = new Deadline();
        this.failure = new Mutex<string | null>(null);
    }

    idle(): boolean {
        let guard = this.active.lock();
        return guard.value.len() === 0;
    }

    find(id: uint32): StreamPlatform | null {
        let guard = this.active.lock();
        return guard.value.get(id).clone();
    }

    forget(id: uint32): StreamPlatform | null {
        let guard = this.active.lock();
        return guard.value.remove(id);
    }

    check(): void {
        let guard = this.failure.lock();
        const failure = guard.value;
        if (failure !== null) {
            throw new Error(failure);
        }
    }
}

export class Stream {
    readonly session: Weak<Session>;
    readonly id: uint32;
    readonly closed: Atomic<boolean>;
    readonly eof: Atomic<boolean>;
    readonly input: Mutex<ByteQueue>;
    readonly decoder: Mutex<StringDecoder>;
    readonly reading: Atomic<boolean>;
    readonly turns: Turns;
    readonly headers: Atomic<boolean>;
    readonly open: Atomic<boolean>;
    readonly writing: Atomic<boolean>;
    readonly ended: Atomic<boolean>;
    readonly waitTrailers: Atomic<boolean>;
    readonly wants: Atomic<boolean>;
    readonly failure: Mutex<string | null>;
    readonly changed: Waiters;
    readonly response: Listeners<Fields>;
    readonly trailers: Listeners<Fields>;
    readonly want: Listeners<Notify>;
    readonly timeouts: Listeners<Notify>;
    readonly errors: Listeners<Failure>;
    readonly close: Listeners<Notify>;
    readonly deadline: Deadline;

    constructor(owner: SessionPlatform, id: uint32, ended: boolean, trailers: boolean) {
        this.session = owner.downgrade();
        this.id = id;
        this.closed = new Atomic<boolean>(false);
        this.eof = new Atomic<boolean>(false);
        this.input = new Mutex<ByteQueue>(new ByteQueue());
        this.decoder = new Mutex<StringDecoder>(new StringDecoder());
        this.reading = new Atomic<boolean>(false);
        this.turns = new Turns();
        this.headers = new Atomic<boolean>(false);
        this.open = new Atomic<boolean>(false);
        this.writing = new Atomic<boolean>(false);
        this.ended = new Atomic<boolean>(ended);
        this.waitTrailers = new Atomic<boolean>(trailers);
        this.wants = new Atomic<boolean>(false);
        this.failure = new Mutex<string | null>(null);
        this.changed = new Waiters();
        this.response = new Listeners<Fields>();
        this.trailers = new Listeners<Fields>();
        this.want = new Listeners<Notify>();
        this.timeouts = new Listeners<Notify>();
        this.errors = new Listeners<Failure>();
        this.close = new Listeners<Notify>();
        this.deadline = new Deadline();
    }

    owner(): SessionPlatform {
        const live = this.session.upgrade();
        if (live === null || live.value.closed.load()) {
            throw new Error(prematureCloseMessage());
        }
        return move(live);
    }

    check(): void {
        let guard = this.failure.lock();
        const failure = guard.value;
        if (failure !== null) {
            throw new Error(failure);
        }
    }

    credit(count: uint32): void {
        const live = this.session.upgrade();
        if (live !== null && !live.value.closed.load() && !this.closed.load() && count > 0) {
            nativeConsume(live.value.engine, this.id, count);
            live.value.output.wake();
        }
    }

    finishCode(code: uint32): void {
        if (code !== 0 && code !== 8) {
            this.finish(`ERR_HTTP2_STREAM_ERROR: Stream closed with code ${code}`);
        } else if (!this.eof.load()) {
            this.finish(prematureCloseMessage());
        } else {
            this.finish(null);
        }
    }

    finish(reason: string | null): void {
        if (this.closed.load()) {
            return;
        }
        this.closed.store(true);
        this.deadline.stop();
        if (reason !== null) {
            {
                let guard = this.failure.lock();
                guard.value = reason.clone();
            }
            emitError(this.errors, new Error(reason));
        }
        this.changed.wake();
        notify(this.close);
    }
}

export function openStream(owner: SessionPlatform, id: uint32, ended: boolean, trailers: boolean): StreamPlatform {
    const stream = new Rc<Stream>(new Stream(owner, id, ended, trailers));
    let guard = owner.value.active.lock();
    guard.value.set(id, stream.clone());
    return move(stream);
}

export function reset(stream: StreamPlatform, code: uint32): void {
    if (stream.value.closed.load()) {
        return;
    }
    const live = stream.value.owner();
    nativeReset(live.value.engine, stream.value.id, code);
    live.value.output.wake();
    stream.value.finishCode(code);
}

export function destroySession(owner: SessionPlatform): void {
    if (owner.value.closed.load()) {
        return;
    }
    owner.value.closed.store(true);
    owner.value.deadline.stop();
    owner.value.socket.close();
    let streams = new Map<uint32, StreamPlatform>();
    {
        let guard = owner.value.active.lock();
        streams = replace(guard.value, new Map<uint32, StreamPlatform>());
    }
    for (const entry of streams) {
        entry.value.value.finish(prematureCloseMessage());
    }
    owner.value.output.wake();
    owner.value.changed.wake();
    notify(owner.value.close);
}

export function setSessionTimeout(owner: SessionPlatform, delay: uint32): void {
    const weak = owner.downgrade();
    owner.value.deadline.set(
        delay,
        move((): void => {
            const live = weak.upgrade();
            if (live === null || live.value.closed.load()) {
                return;
            }
            const handled = notify(live.value.timeouts);
            const registry = live.value.registry.clone();
            if (registry !== null && !notify(registry.value.timeouts) && !handled) {
                destroySession(live);
            }
        }),
    );
}
