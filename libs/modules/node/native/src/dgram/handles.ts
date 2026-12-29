import { Atomic } from "common:atomic";
import { Mutex } from "common:mutex";
import { replace } from "common:ownership";
import { Rc } from "common:rc";
import { drop } from "lang:classes";

import { Listeners } from "../events/transport";
import { Port, closeSocket } from "common:network/socket";
import { Turns } from "common:network/turns";
import { RemoteInfo } from "./state";

export type Message = (message: owned<uint8[]>, info: owned<RemoteInfo>) => Task<void>;

export class Endpoint {
    readonly family: int32;
    readonly reuse: boolean;
    readonly onlyV6: boolean;
    readonly receiveSize: uint32 | null;
    readonly sendSize: uint32 | null;
    readonly socket: Mutex<Port | null>;
    readonly closed: Atomic<boolean>;
    readonly binding: Turns;
    readonly writing: Turns;
    readonly queued: Atomic<uint32>;
    readonly bytes: Atomic<int64>;
    readonly messages: Listeners<Message>;
    readonly listening: Listeners<() => void>;
    readonly connected: Listeners<() => void>;
    readonly closing: Listeners<() => void>;
    readonly errors: Listeners<(error: Error) => void>;

    constructor(family: int32, reuse: boolean, onlyV6: boolean, receiveSize: uint32 | null, sendSize: uint32 | null) {
        this.family = family;
        this.reuse = reuse;
        this.onlyV6 = onlyV6;
        this.receiveSize = receiveSize;
        this.sendSize = sendSize;
        this.socket = new Mutex<Port | null>(null);
        this.closed = new Atomic<boolean>(false);
        this.binding = new Turns();
        this.writing = new Turns();
        this.queued = new Atomic<uint32>(0);
        this.bytes = new Atomic<int64>(0);
        this.messages = new Listeners<Message>();
        this.listening = new Listeners<() => void>();
        this.connected = new Listeners<() => void>();
        this.closing = new Listeners<() => void>();
        this.errors = new Listeners<(error: Error) => void>();
    }

    current(): Port | null {
        if (this.closed.load()) {
            throw new Error("ERR_SOCKET_DGRAM_NOT_RUNNING: Not running");
        }
        let guard = this.socket.lock();
        return guard.value;
    }

    bound(): Port {
        const socket = this.current();
        if (socket === null) {
            throw new Error("EBADF: Bad file descriptor");
        }
        return socket;
    }

    private remove(): Port | null {
        let guard = this.socket.lock();
        return replace(guard.value, null);
    }

    stop(): void {
        this.closed.store(true);
        const socket = this.remove();
        if (socket !== null) {
            closeSocket(socket);
        }
    }

    @drop
    release(this: mut<Endpoint>): void {
        try {
            this.stop();
        } catch {}
    }
}

export class SocketHandle {
    readonly socket: Rc<Endpoint>;

    constructor(socket: owned<Rc<Endpoint>>) {
        this.socket = move(socket);
    }
}
