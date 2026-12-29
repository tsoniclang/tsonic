import { Atomic } from "../atomic";
import { Mutex } from "../mutex";
import { replace } from "../ownership";
import { Rc } from "../rc";
import { Clone } from "lang:capabilities";
import { drop } from "lang:classes";

import { Address, lookup } from "./address";
import {
    Port,
    connectTo,
    openSocket,
    socketIdle,
    closeSocket,
    retireSocket,
    bindSocket,
    endWriting,
    discard,
    readFrom,
    writeTo,
} from "./socket";
import { uncaught } from "../tasks";
import { Waiters } from "../streams/wait";
import { Turns, interruptible, within } from "./turns";

export const defaultAttemptLimit: uint32 = 500;
const closeLimit: uint32 = 2_000;

class Link {
    socket: Port | null;
    received: uint64;
    written: uint64;
    opening: boolean;
    ready: boolean;

    constructor() {
        this.socket = null;
        this.received = 0;
        this.written = 0;
        this.opening = false;
        this.ready = false;
    }
}

class Channel {
    readonly state: Mutex<Link>;
    readonly changed: Waiters;
    readonly closed: Rc<Atomic<boolean>>;
    readonly retired: Rc<Atomic<boolean>>;
    readonly reader: Turns;
    readonly writer: Turns;

    constructor() {
        this.state = new Mutex<Link>(new Link());
        this.changed = new Waiters();
        this.closed = new Rc<Atomic<boolean>>(new Atomic<boolean>(false));
        this.retired = new Rc<Atomic<boolean>>(new Atomic<boolean>(false));
        this.reader = new Turns();
        this.writer = new Turns();
    }

    check(): void {
        if (this.closed.value.load()) {
            throw new Error("ABORT_ERR: Connection aborted");
        }
    }

    start(): void {
        let guard = this.state.lock();
        this.check();
        if (guard.value.opening) {
            throw new Error("ERR_SOCKET_ALREADY_BOUND: Connection already started");
        }
        guard.value.opening = true;
    }

    attach(socket: Port): void {
        let guard = this.state.lock();
        this.check();
        guard.value.socket = socket;
    }

    ready(): void {
        let guard = this.state.lock();
        this.check();
        guard.value.ready = true;
    }

    connected(): boolean {
        let guard = this.state.lock();
        return guard.value.ready;
    }

    received(count: uint32): void {
        let guard = this.state.lock();
        guard.value.received += uint64(count);
    }

    transport(): Port {
        let guard = this.state.lock();
        this.check();
        const socket = guard.value.socket;
        if (!guard.value.ready || socket === null) {
            throw new Error("ENOTCONN: Connection is not ready");
        }
        return socket;
    }

    idle(): boolean {
        if (this.closed.value.load() || this.retired.value.load() || !this.connected()) {
            return false;
        }
        if (!this.reader.idle() || !this.writer.idle()) {
            return false;
        }
        return socketIdle(this.transport());
    }

    forget(socket: Port): boolean {
        let guard = this.state.lock();
        if (!socket.matches(guard.value.socket)) {
            return false;
        }
        guard.value.socket = null;
        return true;
    }

    release(): Port | null {
        let socket: Port | null = null;
        {
            let guard = this.state.lock();
            if (this.closed.value.load()) {
                return null;
            }
            this.closed.value.store(true);
            guard.value.ready = false;
            socket = replace(guard.value.socket, null);
        }
        try {
            this.changed.wake();
        } catch (error) {
            retireSocket(socket);
            throw move(error);
        }
        return socket;
    }

    abort(): void {
        const socket = this.release();
        if (socket !== null) {
            closeSocket(socket);
        }
    }

    @drop
    dispose(this: mut<Channel>): void {
        try {
            this.abort();
        } catch (error) {
            uncaught(move(error));
        }
    }
}

async function attempt(
    channel: owned<Rc<Channel>>,
    address: Address,
    limit: uint32 | null,
    local: Address | null,
): Task<Port | null> {
    const socket = openSocket(address.family, false);
    let connected = false;
    let attached = false;
    try {
        channel.value.attach(socket);
        attached = true;
        if (local !== null) {
            bindSocket(socket, local);
        }
        const pending = connectTo(socket, address);
        if (limit === null) {
            await move(pending);
        } else if (!(await within(move(pending), limit))) {
            return null;
        }
        connected = true;
        return socket;
    } finally {
        if (!connected && (!attached || channel.value.forget(socket))) {
            closeSocket(socket);
        }
    }
}

async function open(
    channel: owned<Rc<Channel>>,
    found: owned<Task<Address[]>>,
    limit: uint32,
    local: Address | null,
): Task<void> {
    channel.value.start();
    let ready = false;
    try {
        const addresses = await interruptible<Address[]>(
            move(found),
            channel.value.changed.clone(),
            channel.value.closed.clone(),
        );
        let index: uint32 = 0;
        while (index < addresses.len()) {
            channel.value.check();
            const address = addresses[index];
            index += 1;
            const last = index === addresses.len();
            let socket: Port | null = null;
            try {
                socket = await attempt(channel.clone(), address, last ? null : limit, local);
            } catch (error) {
                if (last) {
                    throw move(error);
                }
                continue;
            }
            if (socket === null) {
                continue;
            }
            channel.value.ready();
            ready = true;
            return;
        }
        throw new Error("ENOTFOUND: No address for this host");
    } finally {
        if (!ready) {
            channel.value.abort();
        }
    }
}

async function accept(channel: owned<Rc<Channel>>, socket: Port): Task<void> {
    channel.value.start();
    let ready = false;
    try {
        channel.value.attach(socket);
        channel.value.ready();
        ready = true;
    } finally {
        if (!ready) {
            channel.value.abort();
        }
    }
}

async function read(channel: owned<Rc<Channel>>, count: uint32): Task<uint8[] | null> {
    const ticket = channel.value.reader.join();
    try {
        const wait = channel.value.reader.wait(ticket);
        if (wait !== null) {
            await move(wait);
        }
        const socket = channel.value.transport();
        const data = await readFrom(socket, count);
        if (data !== null) {
            channel.value.received(data.len());
        }
        return move(data);
    } finally {
        channel.value.reader.leave(ticket);
    }
}

async function write(channel: owned<Rc<Channel>>, bytes: owned<uint8[]>, keepInput: boolean): Task<void> {
    {
        let guard = channel.value.state.lock();
        guard.value.written += uint64(bytes.len());
    }
    const ticket = channel.value.writer.join();
    let started = false;
    let done = false;
    try {
        const wait = channel.value.writer.wait(ticket);
        if (wait !== null) {
            await move(wait);
        }
        const socket = channel.value.transport();
        if (channel.value.retired.value.load()) {
            throw new Error("EPIPE: Output is closed");
        }
        started = true;
        await writeTo(socket, move(bytes));
        done = true;
    } finally {
        channel.value.writer.leave(ticket);
        if (started && !done) {
            if (keepInput) {
                channel.value.retired.value.store(true);
            } else {
                channel.value.abort();
            }
        }
    }
}

function shutdown(channel: Rc<Channel>): void {
    endWriting(channel.value.transport());
    channel.value.retired.value.store(true);
}

async function end(channel: owned<Rc<Channel>>): Task<void> {
    const ticket = channel.value.writer.join();
    let done = false;
    try {
        const wait = channel.value.writer.wait(ticket);
        if (wait !== null) {
            await move(wait);
        }
        if (!channel.value.retired.value.load()) {
            shutdown(channel);
        }
        done = true;
    } finally {
        channel.value.writer.leave(ticket);
        if (!done) {
            channel.value.abort();
        }
    }
}

async function drain(channel: owned<Rc<Channel>>): Task<void> {
    const socket = channel.value.transport();
    if (!channel.value.retired.value.load()) {
        shutdown(channel);
    }
    const ticket = channel.value.reader.join();
    try {
        const wait = channel.value.reader.wait(ticket);
        if (wait !== null) {
            await move(wait);
        }
        await discard(socket);
    } finally {
        channel.value.reader.leave(ticket);
    }
}

async function close(channel: owned<Rc<Channel>>): Task<void> {
    if (channel.value.closed.value.load()) {
        return;
    }
    const ticket = channel.value.writer.join();
    try {
        const wait = channel.value.writer.wait(ticket);
        if (wait !== null) {
            await move(wait);
        }
        if (channel.value.closed.value.load()) {
            return;
        }
        if (channel.value.connected()) {
            await within(drain(channel.clone()), closeLimit);
        }
    } finally {
        channel.value.writer.leave(ticket);
        channel.value.abort();
    }
}

export class Connection implements Clone {
    private readonly channel: Rc<Channel>;

    constructor() {
        this.channel = new Rc<Channel>(new Channel());
    }

    connect(host: string, port: uint16): Task<void> {
        return this.connect(lookup(host, port, 0, false, 0), defaultAttemptLimit);
    }

    connect(found: owned<Task<Address[]>>, limit: uint32): Task<void> {
        return this.connect(move(found), limit, null);
    }

    connect(found: owned<Task<Address[]>>, limit: uint32, local: Address | null): Task<void> {
        return open(this.channel.clone(), move(found), limit, local);
    }

    accept(socket: Port): Task<void> {
        return accept(this.channel.clone(), socket);
    }

    bytesRead(): uint64 {
        let guard = this.channel.value.state.lock();
        return guard.value.received;
    }

    bytesWritten(): uint64 {
        let guard = this.channel.value.state.lock();
        return guard.value.written;
    }

    idle(): boolean {
        return this.channel.value.idle();
    }

    detach(): Port | null {
        if (!this.idle()) {
            this.abort();
            return null;
        }
        return this.channel.value.release();
    }

    static restore(socket: Port): Connection {
        const result = new Connection();
        result.channel.value.start();
        result.channel.value.attach(socket);
        result.channel.value.ready();
        return move(result);
    }

    socket(): Port {
        return this.channel.value.transport();
    }

    read(count: uint32): Task<uint8[] | null> {
        return read(this.channel.clone(), count);
    }
    write(data: owned<uint8[]>): Task<void> {
        return write(this.channel.clone(), move(data), false);
    }
    upload(data: owned<uint8[]>): Task<void> {
        return write(this.channel.clone(), move(data), true);
    }
    retire(): void {
        this.channel.value.retired.value.store(true);
    }
    end(): Task<void> {
        return end(this.channel.clone());
    }
    close(): Task<void> {
        return close(this.channel.clone());
    }
    abort(): void {
        this.channel.value.abort();
    }
    closed(): boolean {
        return this.channel.value.closed.value.load();
    }
}
