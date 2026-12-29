import { add } from "common:checked";
import { Mutex } from "common:mutex";
import { replace } from "common:ownership";
import { Rc } from "common:rc";
import { Clone } from "lang:capabilities";

import { Connection } from "common:network/connection";
import { Timer, setTimeout, queueMicrotask } from "../timers";
import { Waiters } from "../streams/wait";
import { reportError } from "../subscriptions/report";
import { Decoder, Packet, masked, closeBytes } from "./frames";
import { Destination, handshake } from "./transport";
import { Listeners, WebSocketCloseEvent, WebSocketMessage } from "./events";
import { background } from "common:tasks";

type Cancel = () => void;

class Out {
    readonly data: uint8[];
    readonly size: int64;
    readonly last: boolean;

    constructor(opcode: uint8, payload: Slice<uint8>) {
        this.data = masked(opcode, payload);
        this.size = opcode < 8 ? int64(payload.len()) : 0;
        this.last = opcode === 8;
    }
}

class State {
    phase: uint8;
    protocol: string;
    queued: int64;
    frames: (Out | null)[];
    cursor: uint32;
    cancelOpening: Cancel | null;
    deadline: Timer | null;
    pong: Out | null;

    constructor() {
        this.phase = 0;
        this.protocol = "";
        this.queued = 0;
        this.frames = [];
        this.cursor = 0;
        this.cancelOpening = null;
        this.deadline = null;
        this.pong = null;
    }
}

export class Socket implements Clone {
    readonly connection: Connection;
    readonly opened: Listeners<boolean>;
    readonly messages: Listeners<WebSocketMessage>;
    readonly errors: Listeners<string>;
    readonly closes: Listeners<WebSocketCloseEvent>;
    readonly output: Waiters;
    private readonly state: Rc<Mutex<State>>;

    constructor() {
        this.connection = new Connection();
        this.opened = new Listeners<boolean>();
        this.messages = new Listeners<WebSocketMessage>();
        this.errors = new Listeners<string>();
        this.closes = new Listeners<WebSocketCloseEvent>();
        this.output = new Waiters();
        this.state = new Rc<Mutex<State>>(new Mutex<State>(new State()));
    }

    begin(site: owned<Destination>): void {
        const socket = this.clone();
        const target = new Rc<Destination>(move(site));
        queueMicrotask(
            move((): void => {
                socket.start(target);
            }),
        );
    }

    private start(target: Rc<Destination>): void {
        if (this.phase() !== 0) {
            return;
        }
        try {
            const cancel = background(run(this.clone(), target.clone()));
            let guard = this.state.value.lock();
            if (guard.value.phase === 0) {
                guard.value.cancelOpening = move(cancel);
            }
        } catch (error) {
            this.finish(new WebSocketCloseEvent(1006, "", false), error.message);
        }
    }

    phase(): uint8 {
        let guard = this.state.value.lock();
        return guard.value.phase;
    }

    protocol(): string {
        let guard = this.state.value.lock();
        return guard.value.protocol;
    }

    buffered(): int64 {
        let guard = this.state.value.lock();
        return guard.value.queued;
    }

    open(protocol: string): void {
        let retired: Cancel | null = null;
        {
            let guard = this.state.value.lock();
            if (guard.value.phase !== 0) {
                throw new Error("WebSocket closed during connection");
            }
            guard.value.protocol = protocol;
            guard.value.phase = 1;
            retired = replace(guard.value.cancelOpening, null);
        }
    }

    private cancelOpening(): void {
        let cancel: Cancel | null = null;
        {
            let guard = this.state.value.lock();
            guard.value.phase = 2;
            cancel = replace(guard.value.cancelOpening, null);
        }
        const socket = this.clone();
        try {
            if (cancel !== null) {
                cancel();
            }
        } finally {
            try {
                this.connection.abort();
            } finally {
                queueMicrotask(
                    move((): void => {
                        socket.finish(new WebSocketCloseEvent(1006, "", false), "WebSocket closed during connection");
                    }),
                );
            }
        }
    }

    send(opcode: uint8, data: Slice<uint8>): void {
        const phase = this.phase();
        if (phase === 0) {
            throw new Error("ERR_INVALID_STATE: WebSocket is not open");
        }
        if (phase !== 1) {
            return;
        }
        const frame = new Out(opcode, data);
        {
            let guard = this.state.value.lock();
            const queued = add(guard.value.queued, frame.size);
            if (opcode === 10) {
                guard.value.pong = move(frame);
            } else {
                guard.value.frames.push(move(frame));
            }
            guard.value.queued = queued;
        }
        this.output.wake();
    }

    close(code: int32, reason: string): void {
        const phase = this.phase();
        if (phase >= 2) {
            return;
        }
        if (phase === 0) {
            this.cancelOpening();
            return;
        }
        const frame = new Out(8, closeBytes(code, reason));
        const connection = this.connection.clone();
        const timer = setTimeout(
            move((): void => {
                connection.abort();
            }),
            5000,
        );
        try {
            let guard = this.state.value.lock();
            guard.value.frames.push(move(frame));
            guard.value.deadline = timer.clone();
            guard.value.phase = 2;
        } catch (error) {
            timer.cancel();
            throw move(error);
        }
        this.output.wake();
    }

    take(): Out | null {
        let guard = this.state.value.lock();
        if (guard.value.pong !== null) {
            return replace(guard.value.pong, null);
        }
        if (guard.value.frames.len() === 0) {
            return null;
        }
        const i = guard.value.cursor;
        const next = replace(guard.value.frames[i], null);
        guard.value.cursor += 1;
        if (guard.value.cursor > guard.value.frames.len() / 2) {
            let remaining: (Out | null)[] = [];
            remaining.reserve(guard.value.frames.len() - guard.value.cursor);
            for (let j = guard.value.cursor; j < guard.value.frames.len(); j += 1) {
                remaining.push(replace(guard.value.frames[j], null));
            }
            guard.value.frames = move(remaining);
            guard.value.cursor = 0;
        }
        return move(next);
    }

    wrote(count: int64): void {
        let guard = this.state.value.lock();
        guard.value.queued -= count;
    }

    finish(event: WebSocketCloseEvent, failure: string | null): void {
        let deadline: Timer | null = null;
        let retired: Cancel | null = null;
        {
            let guard = this.state.value.lock();
            if (guard.value.phase === 3) {
                return;
            }
            guard.value.phase = 3;
            deadline = replace(guard.value.deadline, null);
            retired = replace(guard.value.cancelOpening, null);
            guard.value.pong = null;
            guard.value.frames = [];
            guard.value.cursor = 0;
            guard.value.queued = 0;
        }
        try {
            if (deadline !== null) {
                deadline.cancel();
            }
        } catch (error) {
            reportError(move(error));
        }
        try {
            this.connection.abort();
        } catch (error) {
            reportError(move(error));
        }
        this.opened.end();
        this.messages.end();
        try {
            if (failure !== null) {
                this.errors.emit(failure, false);
            }
        } finally {
            this.errors.end();
            try {
                this.closes.emit(event, true);
            } finally {
                this.closes.end();
            }
        }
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
            if (last) {
                return;
            }
        }
    } catch (error) {
        socket.connection.abort();
        throw move(error);
    }
}

async function receive(socket: owned<Socket>, first: owned<uint8[]>): Task<WebSocketCloseEvent> {
    let decoder = new Decoder(move(first));
    while (true) {
        let item: Packet | null = null;
        try {
            item = decoder.next();
        } catch (error) {
            socket.close(decoder.failure, "");
            return new WebSocketCloseEvent(1006, "", false);
        }
        if (item !== null) {
            if (item.opcode === 8) {
                socket.close(item.code, item.text);
                return new WebSocketCloseEvent(item.code, item.text, true);
            }
            if (item.opcode === 9) {
                socket.send(10, item.bytes);
            }
            if (socket.phase() === 1) {
                if (item.opcode === 1) {
                    socket.messages.emit(new WebSocketMessage(item.text), false);
                }
                if (item.opcode === 2) {
                    socket.messages.emit(new WebSocketMessage(item.bytes), false);
                }
            }
            continue;
        }
        const bytes = await socket.connection.read(65536);
        if (bytes === null) {
            throw new Error("WebSocket ended without a close frame");
        }
        decoder.put(move(bytes));
    }
}

async function run(socket: owned<Socket>, site: owned<Rc<Destination>>): Task<void> {
    try {
        if (socket.phase() !== 0) {
            throw new Error("WebSocket closed during connection");
        }
        const opening = await handshake(socket.connection.clone(), move(site));
        const { protocol, first } = move(opening);
        socket.open(protocol);
        socket.opened.emit(true, true);
        socket.opened.end();
        const writer = write(socket.clone());
        const event = await receive(socket.clone(), move(first));
        try {
            await move(writer);
            await socket.connection.close();
        } catch (error) {
            // The peer's valid close determines the event even if its reply fails.
            if (!event.wasClean) {
                throw move(error);
            }
        }
        socket.finish(event, event.wasClean ? null : "Invalid WebSocket frame");
    } catch (error) {
        socket.finish(new WebSocketCloseEvent(1006, "", false), error.message);
    }
}
