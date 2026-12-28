import { Connection } from "common:network/connection";
import { Timer, setTimeout, clearTimeout } from "../timers";
import { Waiters } from "../streams/wait";
import { reportError } from "../subscriptions/report";
import { Decoder, masked, closeBytes } from "./frames";
import { Destination, handshake } from "./transport";
import { Listeners, WebSocketCloseEvent, WebSocketMessage } from "./events";
import { launch } from "./lifetime";

class Out {
    readonly data: uint8[];
    readonly size: int64;
    readonly last: boolean;

    constructor(opcode: uint8, payload: Slice<uint8>) {
        this.data = masked(opcode, payload);
        this.size = opcode < 8 ? int64(payload.count) : 0;
        this.last = opcode === 8;
    }
}

class State {
    phase: uint8;
    protocol: string;
    queued: int64;
    frames: (Out | null)[];
    cursor: uint32;
    owner: Timer | null;
    deadline: Timer | null;
    pong: Out | null;

    constructor() {
        this.phase = 0;
        this.protocol = "";
        this.queued = 0;
        this.frames = [];
        this.cursor = 0;
        this.owner = null;
        this.deadline = null;
        this.pong = null;
    }
}

export class Socket implements Copyable {
    readonly connection: Connection;
    readonly opened: Listeners<boolean>;
    readonly messages: Listeners<WebSocketMessage>;
    readonly errors: Listeners<string>;
    readonly closes: Listeners<WebSocketCloseEvent>;
    readonly output: Waiters;
    private readonly state: Shared<Mutex<State>>;

    constructor() {
        this.connection = new Connection();
        this.opened = new Listeners<boolean>();
        this.messages = new Listeners<WebSocketMessage>();
        this.errors = new Listeners<string>();
        this.closes = new Listeners<WebSocketCloseEvent>();
        this.output = new Waiters();
        this.state = new Shared<Mutex<State>>(new Mutex<State>(new State()));
    }

    begin(site: owned<Destination>): void {
        const activity = new Activity(this, move(site));
        const owner = new Timer(launch(move((): void => { activity.start(); })));
        using guard = this.state.value.lock();
        guard.value.owner = owner;
    }

    phase(): uint8 {
        using guard = this.state.value.lock();
        return guard.value.phase;
    }

    protocol(): string {
        using guard = this.state.value.lock();
        return guard.value.protocol;
    }

    buffered(): int64 {
        using guard = this.state.value.lock();
        return guard.value.queued;
    }

    open(protocol: string): void {
        using guard = this.state.value.lock();
        if (guard.value.phase !== 0) throw new Error("WebSocket closed during connection");
        guard.value.protocol = protocol;
        guard.value.phase = 1;
    }

    send(opcode: uint8, data: Slice<uint8>): void {
        const phase = this.phase();
        if (phase === 0) throw new Error("ERR_INVALID_STATE: WebSocket is not open");
        if (phase !== 1) return;
        const frame = new Out(opcode, data);
        {
            using guard = this.state.value.lock();
            const queued = checked(guard.value.queued + frame.size);
            if (opcode === 10) guard.value.pong = move(frame);
            else guard.value.frames.add(move(frame));
            guard.value.queued = queued;
        }
        this.output.wake();
    }

    close(code: int32, reason: string): void {
        const phase = this.phase();
        if (phase >= 2) return;
        if (phase === 0) {
            {
                using guard = this.state.value.lock();
                guard.value.phase = 2;
            }
            this.connection.abort();
            return;
        }
        const frame = new Out(8, closeBytes(code, reason));
        const connection = copy(this.connection);
        const timer = setTimeout(move((): void => { connection.abort(); }), 5000);
        try {
            using guard = this.state.value.lock();
            guard.value.frames.add(move(frame));
            guard.value.deadline = move(timer);
            guard.value.phase = 2;
        } catch (error) {
            clearTimeout(timer);
            throw move(error);
        }
        this.output.wake();
    }

    take(): Out | null {
        using guard = this.state.value.lock();
        if (guard.value.pong !== null) return replace(guard.value.pong, null);
        if (guard.value.frames.count === 0) return null;
        const i = guard.value.cursor;
        const next = replace(guard.value.frames[i], null);
        guard.value.cursor += 1;
        if (guard.value.cursor > guard.value.frames.count / 2) {
            let remaining: (Out | null)[] = [];
            remaining.reserve(guard.value.frames.count - guard.value.cursor);
            for (let j = guard.value.cursor; j < guard.value.frames.count; j += 1) {
                remaining.add(replace(guard.value.frames[j], null));
            }
            guard.value.frames = move(remaining);
            guard.value.cursor = 0;
        }
        return move(next);
    }

    wrote(count: int64): void {
        using guard = this.state.value.lock();
        guard.value.queued -= count;
    }

    private stop(): void {
        let deadline: Timer | null = null;
        let owner: Timer | null = null;
        {
            using guard = this.state.value.lock();
            guard.value.phase = 3;
            deadline = replace(guard.value.deadline, null);
            owner = replace(guard.value.owner, null);
            guard.value.pong = null;
            guard.value.frames = [];
            guard.value.cursor = 0;
            guard.value.queued = 0;
        }
        clearTimeout(deadline);
        if (owner !== null) owner.cancel();
    }

    detach(): void {
        this.stop();
        this.connection.abort();
        this.opened.end();
        this.messages.end();
        this.errors.end();
    }

    finish(event: WebSocketCloseEvent, failure: string | null): void {
        if (failure !== null) this.errors.emit(failure, false);
        this.detach();
        this.closes.emit(event, true);
        this.closes.end();
    }
}

async function write(socket: owned<Socket>): Task<void> {
    try {
        while (true) {
            const frame = socket.take();
            if (frame === null) {
                await socket.output.next();
                continue;
            }
            const { data, size, last } = move(frame);
            await socket.connection.write(move(data));
            socket.wrote(size);
            if (last) return;
        }
    } catch (error) {
        socket.connection.abort();
        throw move(error);
    }
}

async function receive(socket: owned<Socket>, first: owned<uint8[]>): Task<WebSocketCloseEvent> {
    let decoder = new Decoder(move(first));
    while (true) {
        try {
            const item = decoder.next();
            if (item !== null) {
                if (item.opcode === 8) {
                    socket.close(item.code, item.text);
                    return new WebSocketCloseEvent(item.code, item.text, true);
                }
                if (item.opcode === 9) socket.send(10, item.bytes);
                if (socket.phase() === 1) {
                    if (item.opcode === 1) socket.messages.emit(new WebSocketMessage(item.text), false);
                    if (item.opcode === 2) socket.messages.emit(new WebSocketMessage(item.bytes), false);
                }
                continue;
            }
        } catch (error) {
            socket.close(decoder.failure, "");
            return new WebSocketCloseEvent(1006, "", false);
        }
        const bytes = await socket.connection.read(65536);
        if (bytes === null) throw new Error("WebSocket ended without a close frame");
        decoder.put(move(bytes));
    }
}

async function run(socket: owned<Socket>, site: owned<Shared<Destination>>): Task<void> {
    try {
        if (socket.phase() !== 0) throw new Error("WebSocket closed during connection");
        const opening = await handshake(copy(socket.connection), move(site));
        const { protocol, first } = move(opening);
        socket.open(protocol);
        socket.opened.emit(true, true);
        socket.opened.end();
        const writer = write(copy(socket));
        const event = await receive(copy(socket), move(first));
        try {
            await move(writer);
            await socket.connection.close();
        } catch (error) {
            // The peer's valid close determines the event even if its reply fails.
            if (!event.wasClean) throw move(error);
        }
        socket.finish(event, event.wasClean ? null : "Invalid WebSocket frame");
    } catch (error) {
        socket.finish(new WebSocketCloseEvent(1006, "", false), error.message);
    }
}

class Activity {
    readonly socket: Socket;
    readonly target: Shared<Destination>;
    readonly job: Shared<Mutex<Task<void> | null>>;

    constructor(socket: Socket, site: owned<Destination>) {
        this.socket = copy(socket);
        this.target = new Shared<Destination>(move(site));
        this.job = new Shared<Mutex<Task<void> | null>>(new Mutex<Task<void> | null>(null));
    }

    start(): void {
        const task = run(copy(this.socket), copy(this.target));
        using guard = this.job.value.lock();
        guard.value = move(task);
    }

    @drop
    release(this: mut<Activity>): void {
        try {
            this.socket.detach();
            this.socket.closes.end();
        } catch (error) { reportError(move(error)); }
    }
}
